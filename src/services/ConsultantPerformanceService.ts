import { ConsultantPerformance } from '@/types/managerGuidance';

const PERFORMANCE_API_BASE =
  process.env.NEXT_PUBLIC_PERFORMANCE_API_URL ||
  'https://smartbackend.whencefinancesystem.com/api/performance';

function toNumber(value: any, fallback = 0): number {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback;
  const cleaned = String(value).replace(/,/g, '').replace(/[^0-9.\-]/g, '');
  const parsed = parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeConsultant(c: any): ConsultantPerformance {
  const targetHistory = Array.isArray(c.target_history) ? c.target_history : [];
  return {
    user_id:            toNumber(c.user_id),
    name:               c.name || 'Unknown Consultant',
    office:             toNumber(c.office),
    district:           typeof c.district === 'string' ? c.district : toNumber(c.district),
    province:           typeof c.province === 'string' ? c.province : toNumber(c.province),
    office_name:        c.office_name   || undefined,
    district_name:      c.district_name || (typeof c.district === 'string' ? c.district : undefined),
    province_name:      c.province_name || (typeof c.province === 'string' ? c.province : undefined),
    total_uncollected:  toNumber(c.total_uncollected),
    total_collected:    toNumber(c.total_collected),
    still_uncollected:  toNumber(c.still_uncollected),
    given_out:          toNumber(c.given_out),
    pdua:               toNumber(c.pdua),
    target_met_current: toNumber(c.target_met_current),
    target_history:     targetHistory.map((h: any) => toNumber(h, 0)),
  };
}

export interface ConsultantPerformanceParams {
  /** Filter to a single office. Ignored when the user's job_position is 20 (Executive). */
  officeId?: number;
  /** Filter to all offices in a province. */
  provinceId?: number;
  /**
   * Filter to all offices in a district.
   * Pass this when the caller is a District Manager so every office in the
   * district is included, not just the manager's own office.
   */
  districtId?: number;
  startDate?: string;
  endDate?: string;
  /** The current user's position name (e.g. "District Manager"). Sent as `position` query param. */
  position?: string;
}

/**
 * Fetches consultant loan-performance records from:
 *   GET /api/performance/consultants-performance-by-office
 *
 * Supported query parameters (all optional):
 *   office_id   – single office
 *   district_id – all offices in a district  ← used by District Manager tier
 *   province_id – all offices in a province
 *   start_date  – period start (YYYY-MM-DD)
 *   end_date    – period end   (YYYY-MM-DD)
 *
 * Example for a District Manager:
 *   fetchConsultantPerformance({ districtId: 5, startDate: '2026-11-25', endDate: '2026-12-24' })
 *   → /api/performance/consultants-performance-by-office?district_id=5&start_date=2026-11-25&end_date=2026-12-24
 */
export async function fetchConsultantPerformance(
  params: ConsultantPerformanceParams
): Promise<ConsultantPerformance[]> {
  const { officeId, provinceId, districtId, startDate, endDate, position } = params;

  // Detect Executive Chairperson (job_position 20) — they bypass the office filter.
  let userJobPosition: number | undefined;
  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem('thisUser');
      if (stored) userJobPosition = JSON.parse(stored)?.job_position;
    } catch { /* ignore */ }
  }

  const query = new URLSearchParams();

  // office_id: skip for executives; skip when a broader scope is requested
  const hasDistrictFilter = districtId && districtId > 0;
  const hasProvinceFilter = provinceId && provinceId > 0;
  if (
    userJobPosition !== 20 &&
    !hasDistrictFilter &&
    !hasProvinceFilter &&
    officeId && officeId > 0
  ) {
    query.set('office_id', String(officeId));
  }

  if (hasDistrictFilter) query.set('district_id', String(districtId));
  if (hasProvinceFilter) query.set('province_id', String(provinceId));
  if (position)          query.set('position',    position);
  if (startDate)         query.set('start_date',  startDate);
  if (endDate)           query.set('end_date',    endDate);

  const url = `${PERFORMANCE_API_BASE}/consultants-performance-by-office?${query.toString()}`;

  const response = await fetch(url, {
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      Pragma: 'no-cache',
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch consultant performance: ${response.statusText}`);
  }

  const payload = await response.json();
  const data    = payload?.data ?? payload ?? [];
  const list    = Array.isArray(data) ? data : [data];
  return list.map(normalizeConsultant);
}

// ─── Legacy positional overload kept for backwards compatibility ─────────────
// New code should use fetchConsultantPerformance({ ... }) above.

/**
 * @deprecated Use `fetchConsultantPerformance({ officeId, startDate, endDate, provinceId, districtId })` instead.
 */
export async function fetchConsultantPerformanceByOffice(
  officeId?: number,
  startDate?: string,
  endDate?: string,
  provinceId?: number,
  districtId?: number,
): Promise<ConsultantPerformance[]> {
  return fetchConsultantPerformance({ officeId, startDate, endDate, provinceId, districtId });
}

/**
 * Fetches consultant performance for a province.
 * @deprecated Use `fetchConsultantPerformance({ provinceId, startDate, endDate })` instead.
 */
export async function fetchConsultantPerformanceByProvince(
  provinceId: number,
  startDate?: string,
  endDate?: string,
): Promise<ConsultantPerformance[]> {
  return fetchConsultantPerformance({ provinceId, startDate, endDate });
}

/**
 * Fetches consultant performance for a district.
 * @deprecated Use `fetchConsultantPerformance({ districtId, startDate, endDate })` instead.
 */
export async function fetchConsultantPerformanceByDistrict(
  districtId: number,
  startDate?: string,
  endDate?: string,
): Promise<ConsultantPerformance[]> {
  return fetchConsultantPerformance({ districtId, startDate, endDate });
}

/**
 * Fetches consultant performance for a list of office IDs in parallel and
 * returns a flattened list.
 * @deprecated Use `fetchConsultantPerformance({ districtId })` or `fetchConsultantPerformance({ provinceId })` instead.
 */
export async function fetchConsultantPerformanceByOffices(
  officeIds: number[],
): Promise<ConsultantPerformance[]> {
  const valid = officeIds.filter((id) => id && id > 0);
  if (valid.length === 0) return [];
  const results = await Promise.all(valid.map((id) => fetchConsultantPerformance({ officeId: id })));
  return results.flat();
}
