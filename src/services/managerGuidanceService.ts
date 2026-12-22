import {
  ConsultantPerformance,
  GUIDANCE_THRESHOLDS,
  BONUS_TIERS,
  getBonusTier,
  meetsCollectionRequirement,
  GuidanceSeverity,
  GuidanceStatus,
  ManagerGuidanceRecommendation,
} from '@/types/managerGuidance';

function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Return the highest severity across several issues.
 */
function worstSeverity(...severities: GuidanceSeverity[]): GuidanceSeverity {
  const order: Record<GuidanceSeverity, number> = {
    healthy: 0,
    low: 1,
    medium: 2,
    high: 3,
    critical: 4,
  };
  let worst: GuidanceSeverity = 'healthy';
  for (const s of severities) {
    if (order[s] > order[worst]) worst = s;
  }
  return worst;
}

/**
 * Derive severity that is proportional to the consultant's own portfolio size.
 *
 * still_uncollected as a % of total_uncollected:
 *   ≥ 60%  → critical
 *   ≥ 35%  → high
 *   ≥ 15%  → medium
 *   >  0%  → low
 *
 * given_out as a % of K40,000 target:
 *   0%          → critical  (nothing disbursed)
 *   < 40%       → high
 *   < 70%       → medium
 *   < 100%      → low
 *
 * This prevents a large-portfolio LC from appearing "worse" than a small one
 * purely because their absolute figures are bigger.
 */
function portfolioRelativeSeverity(c: ConsultantPerformance): GuidanceSeverity {
  const severities: GuidanceSeverity[] = [];

  // Collection ratio
  if (c.total_uncollected > 0) {
    const collectionRatio = c.still_uncollected / c.total_uncollected;
    if (collectionRatio >= 0.6)       severities.push('critical');
    else if (collectionRatio >= 0.35) severities.push('high');
    else if (collectionRatio >= 0.15) severities.push('medium');
    else if (collectionRatio > 0)     severities.push('low');
  }

  // Disbursement ratio vs K40,000 target
  const disbRatio = c.given_out / GUIDANCE_THRESHOLDS.BAND_GIVEN_OUT;
  if (disbRatio === 0)        severities.push('critical');
  else if (disbRatio < 0.4)   severities.push('high');
  else if (disbRatio < 0.7)   severities.push('medium');
  else if (disbRatio < 1.0)   severities.push('low');

  return severities.length > 0 ? worstSeverity(...severities) : 'low';
}

export class ManagerGuidanceService {
  private static instance: ManagerGuidanceService;
  private constructor() {}

  static getInstance(): ManagerGuidanceService {
    if (!ManagerGuidanceService.instance) {
      ManagerGuidanceService.instance = new ManagerGuidanceService();
    }
    return ManagerGuidanceService.instance;
  }

  /**
   * Build poor-performance recommendations from consultant performance records.
   *
   * Business rules applied:
   *   1. Minimum target: K40,000 disbursed per month.
   *   2. Collection gate (month 2+): previous-cycle outstanding must be below K5,000
   *      to be "on target" and to qualify for disbursements above the base K40,000.
   *   3. Bonus tiers: K50k → K1,000 | K80k → K3,000 | K120k → K4,000 net,
   *      only when the collection requirement is met.
   *   4. Portfolio takeover: if an LC's outstanding stays ≥ K5,000, consider
   *      temporarily assigning the portfolio to a high-performing LC until
   *      collections drop below K5,000, controlling defaults and enabling growth.
   *   5. PDUA, still_uncollected and total_uncollected remain secondary flags.
   */
  generateRecommendations(input: {
    consultants: ConsultantPerformance[];
    maxRecommendations?: number;
  }): ManagerGuidanceRecommendation[] {
    const { consultants, maxRecommendations = 5 } = input;
    const recommendations: ManagerGuidanceRecommendation[] = [];

    for (const c of consultants) {
      const issues: string[] = [];
      const collectionOk = meetsCollectionRequirement(c.still_uncollected);

      // ── 1. Collection gate ────────────────────────────────────────────────
      if (!collectionOk) {
        issues.push(
          `Previous-cycle outstanding of K${c.still_uncollected.toLocaleString()} exceeds the K${GUIDANCE_THRESHOLDS.COLLECTION_REQUIRED.toLocaleString()} collection requirement — LC is below target regardless of disbursements`
        );
      }

      // ── 2. Below base disbursement target ─────────────────────────────────
      if (c.given_out < GUIDANCE_THRESHOLDS.BAND_GIVEN_OUT) {
        issues.push(
          `Disbursement of K${c.given_out.toLocaleString()} is below the K${GUIDANCE_THRESHOLDS.BAND_GIVEN_OUT.toLocaleString()} minimum target`
        );
      }

      // ── 3. PDUA low ───────────────────────────────────────────────────────
      if (c.pdua > 0 && c.pdua < GUIDANCE_THRESHOLDS.PDUA_LOW) {
        issues.push(
          `PDUA of ${(c.pdua * 100).toFixed(0)}% is below the ${(GUIDANCE_THRESHOLDS.PDUA_LOW * 100).toFixed(0)}% floor`
        );
      }

      // ── 4. Still uncollected high ─────────────────────────────────────────
      if (c.still_uncollected > GUIDANCE_THRESHOLDS.STILL_UNCOLLECTED_HIGH) {
        issues.push(
          `Still uncollected of K${c.still_uncollected.toLocaleString()} exceeds the K${GUIDANCE_THRESHOLDS.STILL_UNCOLLECTED_HIGH.toLocaleString()} ceiling`
        );
      }

      // ── 5. Total uncollected high ─────────────────────────────────────────
      if (c.total_uncollected > GUIDANCE_THRESHOLDS.TOTAL_UNCOLLECTED_HIGH) {
        issues.push(
          `Total uncollected of K${c.total_uncollected.toLocaleString()} exceeds the K${GUIDANCE_THRESHOLDS.TOTAL_UNCOLLECTED_HIGH.toLocaleString()} ceiling`
        );
      }

      // ── 6. Current target missed ──────────────────────────────────────────
      if (c.target_met_current === 0) {
        issues.push('Current cycle target was missed');
      }

      if (issues.length === 0) continue;

      // ── Bonus analysis ────────────────────────────────────────────────────
      const currentBonusTier = collectionOk ? getBonusTier(c.given_out) : null;
      // Build ascending list so we can find the next tier above the current one
      const ascTiers = [...BONUS_TIERS].reverse();
      const currentTierIdx = currentBonusTier
        ? ascTiers.findIndex((t) => t.threshold === currentBonusTier.threshold)
        : -1;
      const nextTier = ascTiers[currentTierIdx + 1] ?? null;

      const bonusAnalysis: ManagerGuidanceRecommendation['bonusAnalysis'] = {
        currentTierLabel: currentBonusTier?.label ?? null,
        currentTierBonus: currentBonusTier?.bonus ?? null,
        nextTierLabel: nextTier?.label ?? null,
        nextTierShortfall: nextTier ? Math.max(0, nextTier.threshold - c.given_out) : null,
        blockedByCollection: !collectionOk,
        stillUncollected: c.still_uncollected,
      };

      // ── Recommended action ────────────────────────────────────────────────
      let recommendedAction: string;

      if (!collectionOk) {
        const shortfall = c.still_uncollected - GUIDANCE_THRESHOLDS.COLLECTION_REQUIRED;
        recommendedAction =
          `Prioritise collecting at least K${shortfall.toLocaleString()} from ${c.name}'s outstanding portfolio ` +
          `to bring previous-cycle balance below K${GUIDANCE_THRESHOLDS.COLLECTION_REQUIRED.toLocaleString()}. ` +
          `Until then, limit disbursements to K${GUIDANCE_THRESHOLDS.BAND_GIVEN_OUT.toLocaleString()} and ` +
          `consider temporarily assigning the portfolio to a high-performing LC to accelerate recovery.`;
      } else if (c.given_out < GUIDANCE_THRESHOLDS.BAND_GIVEN_OUT) {
        const gap = GUIDANCE_THRESHOLDS.BAND_GIVEN_OUT - c.given_out;
        recommendedAction =
          `Coach ${c.name} to disburse an additional K${gap.toLocaleString()} to reach the K${GUIDANCE_THRESHOLDS.BAND_GIVEN_OUT.toLocaleString()} minimum. ` +
          `Collection is healthy — focus is entirely on new loan origination.`;
      } else if (nextTier) {
        const shortfallAmt = nextTier.threshold - c.given_out;
        recommendedAction =
          `${c.name} is on track (K${c.given_out.toLocaleString()} disbursed). ` +
          `Disbursing an additional K${shortfallAmt.toLocaleString()} reaches the ${nextTier.label} tier and unlocks a K${nextTier.bonus.toLocaleString()} net bonus. ` +
          `Ensure previous-cycle outstanding stays below K${GUIDANCE_THRESHOLDS.COLLECTION_REQUIRED.toLocaleString()} to remain eligible.`;
      } else {
        recommendedAction =
          `${c.name} has reached the top bonus tier. Focus on maintaining collections below ` +
          `K${GUIDANCE_THRESHOLDS.COLLECTION_REQUIRED.toLocaleString()} to protect eligibility and prevent portfolio defaults.`;
      }

      const severity = worstSeverity(...issues.map((issue) => this.classifyIssue(issue, collectionOk)));
      const issuesDisplay = issues.join('; ');
      const band = c.given_out < GUIDANCE_THRESHOLDS.BAND_GIVEN_OUT
        ? `Below ${GUIDANCE_THRESHOLDS.BAND_GIVEN_OUT.toLocaleString()}`
        : undefined;

      recommendations.push({
        id: uid('guidance_consultant'),
        kpi: 'Consultant Performance',
        kpiCode: 'consultant_performance',
        severity,
        level: 'consultant',
        consultantId: c.user_id,
        consultantName: c.name,
        officeName: c.office_name,
        districtName: c.district_name || String(c.district),
        provinceName: c.province_name || String(c.province),
        issues,
        band,
        currentValue: c.given_out,
        target: GUIDANCE_THRESHOLDS.BAND_GIVEN_OUT,
        benchmark: c.given_out,
        variance: c.given_out - GUIDANCE_THRESHOLDS.BAND_GIVEN_OUT,
        trend: 'stable',
        whatNeedsAttention: `${c.name} — ${issuesDisplay}`,
        whyAttentionIsNeeded: `Consultant performance flags: ${issuesDisplay}.`,
        recommendedAction,
        route: `/lms/kpi-dashboard?tab=consultant_performance`,
        priority: 50,
        createdAt: new Date().toISOString(),
        status: 'generated',
        collectionEligible: collectionOk,
        bonusAnalysis,
      });
    }

    return this.rankRecommendations(recommendations).slice(0, maxRecommendations);
  }

  private classifyIssue(issue: string, collectionOk = true): GuidanceSeverity {
    // Collection gate failure blocks all higher disbursements — most critical flag
    if (issue.includes('collection requirement')) return 'critical';
    if (issue.includes('target was missed')) return collectionOk ? 'high' : 'critical';
    if (issue.includes('minimum target')) return 'high';
    if (issue.includes('below the K') && issue.includes('band')) return 'high';
    if (issue.includes('PDUA')) return 'medium';
    if (issue.includes('still uncollected')) return 'medium';
    return 'medium';
  }

  rankRecommendations(recommendations: ManagerGuidanceRecommendation[]): ManagerGuidanceRecommendation[] {
    return [...recommendations].sort((a, b) => {
      const severityOrder: Record<GuidanceSeverity, number> = {
        healthy: 0,
        low: 1,
        medium: 2,
        high: 3,
        critical: 4,
      };
      const sevDiff = severityOrder[b.severity] - severityOrder[a.severity];
      if (sevDiff !== 0) return sevDiff;
      return b.priority - a.priority;
    });
  }

  updateStatus(
    recommendations: ManagerGuidanceRecommendation[],
    id: string,
    status: GuidanceStatus
  ): ManagerGuidanceRecommendation[] {
    return recommendations.map((r) => (r.id === id ? { ...r, status } : r));
  }

  markAllViewed(recommendations: ManagerGuidanceRecommendation[]): ManagerGuidanceRecommendation[] {
    return recommendations.map((r) => (r.status === 'generated' ? { ...r, status: 'viewed' } : r));
  }
}

export const managerGuidanceService = ManagerGuidanceService.getInstance();
