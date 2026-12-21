'use client';

import { useMemo, useState, useEffect } from 'react';
import { useUserPosition } from '@/hooks/useUserPosition';
import { useOffice } from '@/hooks/useOffice';
import { fetchConsultantPerformance } from '@/services/ConsultantPerformanceService';
import { GuidanceEngineInput, ManagerContext } from '@/types/managerGuidance';

// ─── ID resolution helpers ────────────────────────────────────────────────────
// Priority order for each ID:
//   1. Direct field on the synced user object  (most reliable after API sync)
//   2. Office record looked up via useOffice   (covers DM/PM whose IDs live on the office)
//   3. localStorage snapshot                   (immediate value before API sync)
//   4. Zero (safe fallback — triggers no-filter fetch)

function readLocalUser(): Record<string, any> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem('thisUser');
    return raw ? JSON.parse(raw) : {};
  } catch { return {}; }
}

function resolveOfficeId(
  user: Record<string, any> | null,
): number {
  const src = user ?? readLocalUser();
  return Number(src?.office_id ?? src?.officeId ?? 0);
}

function resolveProvinceId(
  user: Record<string, any> | null,
  officeRecord: { provinceId?: any; province_id?: any } | null,
): number {
  const src = user ?? readLocalUser();
  // 1. Direct on user
  const fromUser = Number(src?.province_id ?? src?.provinceId ?? 0);
  if (fromUser > 0) return fromUser;
  // 2. From the user's office record — stored as string after useOffice normalisation
  const fromOffice = Number(officeRecord?.provinceId ?? officeRecord?.province_id ?? 0);
  if (fromOffice > 0) return fromOffice;
  return 0;
}

function resolveDistrictId(
  user: Record<string, any> | null,
  officeRecord: { districtId?: any; district_id?: any } | null,
): number {
  const src = user ?? readLocalUser();
  // 1. Direct on user
  const fromUser = Number(
    src?.district_id  ??
    src?.districtId   ??
    src?.office?.district_id ??
    src?.office?.districtId  ??
    0,
  );
  if (fromUser > 0) return fromUser;
  // 2. From the user's office record — stored as string after useOffice normalisation
  const fromOffice = Number(officeRecord?.districtId ?? officeRecord?.district_id ?? 0);
  if (fromOffice > 0) return fromOffice;
  return 0;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useAutoManagerGuidanceInput(enabled: boolean): GuidanceEngineInput | null {
  const {
    user,
    positionId,
    positionName,
    resolvedTier,
    isLoading: isPositionLoading,
  } = useUserPosition();

  // useOffice gives us the full office record — district/province IDs live here
  // for managers whose user record doesn't carry them directly.
  const { getOffice, loading: isOfficeLoading } = useOffice();

  // Resolve the user's office record once the user object is available.
  const officeRecord = useMemo(() => {
    const rawOfficeId = Number(
      (user as any)?.office_id ??
      (user as any)?.officeId  ??
      readLocalUser()?.office_id ??
      0,
    );
    return rawOfficeId > 0 ? (getOffice(rawOfficeId) ?? null) : null;
  }, [user, getOffice]);

  // Derive all three scope IDs using the enriched resolution chain.
  const officeId   = useMemo(() => resolveOfficeId(user as Record<string, any> | null), [user]);
  const provinceId = useMemo(() => resolveProvinceId(user as Record<string, any> | null, officeRecord), [user, officeRecord]);
  const districtId = useMemo(() => resolveDistrictId(user as Record<string, any> | null, officeRecord), [user, officeRecord]);

  const managerContext: ManagerContext = useMemo(() => ({
    userId:       Number((user as any)?.id ?? 0),
    officeId,
    provinceId,
    districtId,
    positionId:   positionId  || 0,
    positionName: positionName || '',
    userTier:     resolvedTier,
  }), [user, officeId, provinceId, districtId, positionId, positionName, resolvedTier]);

  type ConsultantList = import('@/types/managerGuidance').ConsultantPerformance[];

  const [fetchedData, setFetchedData]   = useState<{ consultants: ConsultantList } | null>(null);
  const [fetchError,  setFetchError]    = useState<string | null>(null);

  // Cycle: 25th of previous month → 24th of current month
  const dateRange = useMemo(() => {
    const now   = new Date();
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 25));
    const end   = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(),     24));
    const fmt   = (d: Date) =>
      `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    return { startDate: fmt(start), endDate: fmt(end) };
  }, []);

  // Guard: don't fetch until position AND office list have both resolved.
  // For district/province tiers we also wait until we have a valid scoped ID —
  // fetching without it would pull unscoped data for the wrong audience.
  const idsReady = useMemo(() => {
    if (!enabled || isPositionLoading || isOfficeLoading) return false;
    switch (resolvedTier) {
      case 'branch':     return officeId   > 0;
      case 'district':   return districtId > 0;
      case 'province':   return provinceId > 0;
      default:           return true; // institution — no scoping needed
    }
  }, [enabled, isPositionLoading, isOfficeLoading, resolvedTier, officeId, districtId, provinceId]);

  useEffect(() => {
    if (!idsReady) return;

    let cancelled = false;

    async function load() {
      try {
        let consultants: ConsultantList;

        switch (resolvedTier) {

          case 'branch':
            consultants = await fetchConsultantPerformance({
              officeId:  officeId,
              position:  resolvedTier,
              startDate: dateRange.startDate,
              endDate:   dateRange.endDate,
            });
            // Office IDs are numeric in the API — safe to filter
            consultants = consultants.filter((c) => Number(c.office) === officeId);
            break;

          case 'district':
            // Backend scopes by district_id — trust the response, no client filter
            consultants = await fetchConsultantPerformance({
              districtId: districtId,
              position:   resolvedTier,
              startDate:  dateRange.startDate,
              endDate:    dateRange.endDate,
            });
            break;

          case 'province':
            // Backend scopes by province_id — trust the response, no client filter
            consultants = await fetchConsultantPerformance({
              provinceId: provinceId,
              position:   resolvedTier,
              startDate:  dateRange.startDate,
              endDate:    dateRange.endDate,
            });
            break;

          default:
            consultants = await fetchConsultantPerformance({
              position:  resolvedTier,
              startDate: dateRange.startDate,
              endDate:   dateRange.endDate,
            });
        }

        if (!cancelled) {
          setFetchedData({ consultants });
          setFetchError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setFetchError(err instanceof Error ? err.message : 'Failed to load consultant performance');
          setFetchedData(null);
        }
      }
    }

    load();
    return () => { cancelled = true; };

  }, [idsReady, resolvedTier, officeId, provinceId, districtId, dateRange]);

  return useMemo(() => {
    if (!enabled) return null;
    return {
      managerContext,
      consultants:        fetchedData?.consultants ?? [],
      dateRange,
      maxRecommendations: 1000,
    };
  }, [enabled, managerContext, fetchedData?.consultants, dateRange]);
}
