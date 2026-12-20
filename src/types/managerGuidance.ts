export type GuidanceSeverity = 'healthy' | 'low' | 'medium' | 'high' | 'critical';
export type GuidanceLevel = 'institution' | 'province' | 'district' | 'office' | 'consultant';
export type GuidanceStatus = 'generated' | 'viewed' | 'action_started' | 'resolved' | 'dismissed' | 'snoozed';
export type TrendDirection = 'improving' | 'stable' | 'declining' | 'rapidly_declining';
export type ManagerRoleTier = 'branch' | 'district' | 'province' | 'institution';

export interface OrgUnit {
  id: number;
  name: string;
}

/**
 * A single consultant's loan-performance record returned by the Performance API
 * (`GET /api/performance/consultants-performance-by-office`).
 */
export interface ConsultantPerformance {
  user_id: number;
  name: string;
  office: number;
  district: number | string;
  province: number | string;
  office_name?: string;
  district_name?: string;
  province_name?: string;
  total_uncollected: number;
  total_collected: number;
  still_uncollected: number;
  given_out: number;
  pdua: number;               // total_collected / total_uncollected (decimal)
  target_met_current: number; // 1 = met, 0 = missed
  target_history: number[];
}

/**
 * Thresholds used to decide whether a consultant shows "poor performance".
 * A consultant appears in the guidance sheet only when at least one condition below is true.
 */
export const GUIDANCE_THRESHOLDS = {
  /** Minimum monthly disbursement target. */
  BAND_GIVEN_OUT: 40000,
  /** PDUA below this is flagged as low. */
  PDUA_LOW: 0.40,
  /** still_uncollected above this is flagged as high. */
  STILL_UNCOLLECTED_HIGH: 3000,
  /** total_uncollected above this is flagged as high. */
  TOTAL_UNCOLLECTED_HIGH: 8000,
  /**
   * From the second month onwards, previous-cycle outstanding (including interest)
   * must be below this value to qualify for disbursements above the base target
   * and to be considered "on target" at all.
   */
  COLLECTION_REQUIRED: 5000,
} as const;

/**
 * Bonus disbursement tiers. Each LC who hits the threshold AND meets the
 * collection requirement earns the corresponding net bonus.
 */
export const BONUS_TIERS = [
  { threshold: 120_000, bonus: 4_000, label: 'K120,000+' },
  { threshold: 80_000,  bonus: 3_000, label: 'K80,000+' },
  { threshold: 50_000,  bonus: 1_000, label: 'K50,000+' },
] as const;

/** Derive which bonus tier (if any) an LC qualifies for given their disbursement amount. */
export function getBonusTier(givenOut: number): typeof BONUS_TIERS[number] | null {
  for (const tier of BONUS_TIERS) {
    if (givenOut >= tier.threshold) return tier;
  }
  return null;
}

/** True when the LC's previous-cycle outstanding is low enough to allow higher disbursements. */
export function meetsCollectionRequirement(stillUncollected: number): boolean {
  return stillUncollected < GUIDANCE_THRESHOLDS.COLLECTION_REQUIRED;
}

export interface ManagerGuidanceRecommendation {
  id: string;
  kpi: string;
  kpiCode: string;
  severity: GuidanceSeverity;
  level: GuidanceLevel;
  province?: OrgUnit;
  district?: OrgUnit;
  office?: OrgUnit;
  consultantId?: number;
  consultantName?: string;
  officeName?: string;
  districtName?: string;
  provinceName?: string;
  /** Poor-performance conditions that triggered this recommendation. */
  issues: string[];
  /** Band label when the consultant is below the given-out band (e.g. "Below 40,000"). */
  band?: string;
  currentValue: number | string;
  target: number | string;
  benchmark: number | string;
  variance: number | string;
  trend: TrendDirection;
  whatNeedsAttention: string;
  whyAttentionIsNeeded: string;
  recommendedAction: string;
  route: string;
  routePreserveFilters?: Record<string, any>;
  priority: number;
  createdAt: string;
  status: GuidanceStatus;
  /**
   * Whether the LC's previous-cycle outstanding is below K5,000, making them
   * eligible to disburse above the base target and qualify for bonuses.
   */
  collectionEligible?: boolean;
  /**
   * Bonus analysis derived from the LC's disbursement and collection status.
   */
  bonusAnalysis?: {
    currentTierLabel: string | null;
    currentTierBonus: number | null;
    nextTierLabel: string | null;
    nextTierShortfall: number | null;
    blockedByCollection: boolean;
    stillUncollected: number;
  };
}

/**
 * Legacy rule type retained for the kpiGuidanceRules config file. The guidance
 * engine no longer evaluates KPI rules — it evaluates consultant performance
 * against GUIDANCE_THRESHOLDS instead.
 */
export interface KPIGuidanceRule {
  kpiCode: string;
  kpiName: string;
  target: number;
  warningThreshold: number;
  criticalThreshold: number;
  higherIsBetter: boolean;
  severityRules: {
    healthy: (current: number, target: number) => boolean;
    low: (current: number, target: number) => boolean;
    medium: (current: number, target: number) => boolean;
    high: (current: number, target: number) => boolean;
    critical: (current: number, target: number) => boolean;
  };
  recommendedActions: {
    branch: string;
    district: string;
    province: string;
    institution: string;
  };
  applicableRoles: ManagerRoleTier[];
  route: string;
  category: string;
}

export interface ManagerContext {
  userId: number;
  officeId: number;
  provinceId: number;
  districtId?: number;
  positionId: number;
  positionName: string;
  userTier: ManagerRoleTier;
}

export interface GuidanceEngineInput {
  managerContext: ManagerContext;
  /** Consultant performance records to evaluate. Only poor performers are surfaced. */
  consultants: ConsultantPerformance[];
  /** Date range used for the fetched consultant performance (optional, for display). */
  dateRange?: { startDate?: string; endDate?: string };
  maxRecommendations?: number;
}
