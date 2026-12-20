'use client';

import { useMemo, useState, useEffect } from 'react';
import { useUserPosition } from '@/hooks/useUserPosition';
import { fetchConsultantPerformance } from '@/services/ConsultantPerformanceService';
import { GuidanceEngineInput, ManagerContext } from '@/types/managerGuidance';

// ─── Org-id resolvers ─────────────────────────────────────────────────────────
// All three read from the reactive `user` object first (populated after the
// useUserPosition API sync), then fall back to a synchronous localStorage read
// so there is always a value even on the first render.

function readLocalUser(): Record<string, any> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem('thisUser');
    return raw ? JSON.parse(raw) : {};
  } catch { return {}; }
}

function resolveOfficeId(user: Record<string, any> | null): number {
  const src = user ?? readLocalUser();
  return Number(src?.office_id ?? src?.officeId ?? 0);
}

function resolveProvinceId(user: Record<string, any> | null): number {
  const src = user ?? readLocalUser();
  return Number(src?.province_id ?? src?.provinceId ?? 0);
}

function resolveDistrictId(user: Record<string, any> | null): number {
  const src = user ?? readLocalUser();
  // district_id may be a direct field or nested under office
  const id = Number(
    src?.district_id  ??
    src?.districtId   ??
    src?.office?.district_id ??
    src?.office?.districtId  ??
    0
  );
  return id;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useAutoManagerGuidanceInput(enabled: boolean): GuidanceEngineInput | null {
  // resolvedTier is the authoritative tier computed inside useUserPosition
  // from job_position first, then the tier string — no duplicate logic here.
  const {
    user,
    positionId,
    positionName,
    userTier,
    resolvedTier,
    isLoading: isPositionLoading,
  } = useUserPosition();

  // All three IDs are derived reactively from `user` so they update once the
  // API sync inside useUserPosition completes.
  const officeId   = useMemo(() => resolveOfficeId(user   as Record<string, any> | null), [user]);
  const provinceId = useMemo(() => resolveProvinceId(user as Record<string, any> | null), [user]);
  const districtId = useMemo(() => resolveDistrictId(user as Record<string, any> | null), [user]);

  const managerContext: ManagerContext = useMemo(() => ({
    userId:       0,
    officeId:     officeId,
    provinceId:   provinceId,
    districtId:   districtId,
    positionId:   positionId  || 0,
    positionName: positionName || '',
    userTier:     resolvedTier,
  }), [officeId, provinceId, districtId, positionId, positionName, resolvedTier]);

  interface ConsultantData {
    consultants: import('@/types/managerGuidance').ConsultantPerformance[];
  }

  const [fetchedData, setFetchedData] = useState<ConsultantData | null>(null);
  const [fetchError,  setFetchError]  = useState<string | null>(null);

  // Cycle: 25th of previous month → 24th of current month
  const dateRange = useMemo(() => {
    const now   = new Date();
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 25));
    const end   = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(),     24));
    const fmt   = (d: Date) =>
      `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    return { startDate: fmt(start), endDate: fmt(end) };
  }, []);

  useEffect(() => {
    // Wait until enabled AND position data has resolved so all IDs are accurate.
    if (!enabled || isPositionLoading) return;

    let cancelled = false;

    async function load() {
      try {
        let consultants: import('@/types/managerGuidance').ConsultantPerformance[];

        switch (resolvedTier) {

          case 'branch':
            // Branch Manager / Loan Consultant — scope to their own office only.
            // URL: ?office_id=X&position=branch&start_date=...&end_date=...
            consultants = await fetchConsultantPerformance({
              officeId:  officeId > 0 ? officeId : undefined,
              position:  resolvedTier,
              startDate: dateRange.startDate,
              endDate:   dateRange.endDate,
            });
            // Client-side guard: keep only consultants from this office
            if (officeId > 0) {
              consultants = consultants.filter(
                (c) => Number(c.office) === officeId
              );
            }
            break;

          case 'district':
            // District Manager — ALL offices in the district.
            // URL: ?district_id=X&position=district&start_date=...&end_date=...
            consultants = await fetchConsultantPerformance({
              districtId: districtId > 0 ? districtId : undefined,
              position:   resolvedTier,
              startDate:  dateRange.startDate,
              endDate:    dateRange.endDate,
            });
            // Client-side guard: keep only consultants from this district
            // (backend may ignore district_id and return all)
            if (districtId > 0) {
              consultants = consultants.filter(
                (c) => Number(c.district) === districtId
              );
            }
            break;

          case 'province':
            // Provincial Manager — ALL offices in the province.
            // URL: ?province_id=X&position=province&start_date=...&end_date=...
            consultants = await fetchConsultantPerformance({
              provinceId: provinceId > 0 ? provinceId : undefined,
              position:   resolvedTier,
              startDate:  dateRange.startDate,
              endDate:    dateRange.endDate,
            });
            // Client-side guard: keep only consultants from this province
            if (provinceId > 0) {
              consultants = consultants.filter(
                (c) => Number(c.province) === provinceId
              );
            }
            break;

          default:
            // Institution / Executive — all consultants, no scope filter.
            // URL: ?position=institution&start_date=...&end_date=...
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

  // Re-fetch whenever any of the scope identifiers change (e.g. after position sync).
  }, [enabled, isPositionLoading, resolvedTier, officeId, provinceId, districtId, dateRange]);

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
