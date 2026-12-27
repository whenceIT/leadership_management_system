import { fetchEfficiencyRatio } from '@/services/EfficiencyRatioService';
import { fetchGrowthTrajectory } from '@/services/GrowthTrajectoryService';
import { fetchLongTermDelinquency } from '@/services/LongTermDelinquencyService';
import { fetchMonth1DefaultPerformance } from '@/services/Month1DefaultPerformanceService';
import { fetchMonth3RecoveryAchievements } from '@/services/Month3RecoveryAchievementsService';
import { fetchPortfolioQuality } from '@/services/PortfolioQualityService';
import { fetchProductDiversification } from '@/services/ProductDiversificationService';
import { fetchProductRiskScore } from '@/services/ProductRiskScoreService';
import { fetchProfitabilityContribution } from '@/services/ProfitabilityContributionService';
import { fetchRevenueAchievements } from '@/services/RevenueAchievementsService';
import { fetchRollRateControl } from '@/services/RollRateControlService';
import { fetchYieldAchievements } from '@/services/YieldAchievementsService';

type MetricData = Record<string, any>;

interface HeadlineMetricConfig {
  aliases: string[];
  fetchOffice: (officeId: number) => Promise<MetricData>;
  readScore: (data: MetricData) => number;
  writeScore: (data: MetricData, score: number) => MetricData;
  sumFields?: string[];
}

const metricConfigs: HeadlineMetricConfig[] = [
  {
    aliases: ['Portfolio quality', 'Portfolio Quality Score'],
    fetchOffice: fetchPortfolioQuality,
    readScore: data => firstFinite(data, ['PAR', 'average_score', 'score']),
    writeScore: (data, score) => ({ ...data, PAR: score, average_score: score, score }),
    sumFields: ['total_outstanding', 'overdue_outstanding']
  },
  {
    aliases: ['Product distribution mix', 'Product diversification'],
    fetchOffice: fetchProductDiversification,
    readScore: data => firstFinite(data, ['HHI', 'average_HHI']),
    writeScore: (data, score) => ({ ...data, HHI: score, average_HHI: score, average_score: score }),
    sumFields: ['total_clients']
  },
  {
    aliases: ['Revenue yield per product', 'Yield Achievement'],
    fetchOffice: fetchYieldAchievements,
    readScore: data => firstFinite(data, ['effective_interest_rate', 'average_score']),
    writeScore: (data, score) => ({ ...data, effective_interest_rate: score, average_score: score }),
    sumFields: ['total_principal_disbursed', 'total_interest_earned']
  },
  {
    aliases: ['Product risk contribution', 'Product Risk Score'],
    fetchOffice: fetchProductRiskScore,
    readScore: data => firstFinite(data, ['defaulted_rate', 'average_score']),
    writeScore: (data, score) => ({ ...data, defaulted_rate: score, average_score: score }),
    sumFields: ['total_disbursed', 'total_defaulted']
  },
  {
    aliases: ['Margin alignment with strategy', 'Efficiency Ratio (CIR)', 'Cost-to-income ratios'],
    fetchOffice: fetchEfficiencyRatio,
    readScore: data => {
      const cir = firstFinite(data, ['CIR']);
      return Number.isFinite(cir) ? cir * 100 : firstFinite(data, ['average_score', 'score']);
    },
    writeScore: (data, score) => ({ ...data, CIR: score / 100, average_score: score, score }),
    sumFields: ['operating_costs', 'income', 'repayments', 'disbursed']
  },
  {
    aliases: ['Default rate (branch, province, institutional)', 'Default contribution', 'Month-1 Default Performance'],
    fetchOffice: fetchMonth1DefaultPerformance,
    readScore: data => firstFinite(data, ['month_1_default_rate', 'average_month_1_default_rate', 'average_score']),
    writeScore: (data, score) => ({
      ...data,
      month_1_default_rate: score,
      average_month_1_default_rate: score,
      average_score: score
    }),
    sumFields: ['total_disbursed', 'month_1_defaulted']
  },
  {
    aliases: ['Default aging analysis', 'Long-Term Delinquency Risk'],
    fetchOffice: fetchLongTermDelinquency,
    readScore: data => firstFinite(data, ['long_term_default_rate', 'average_score']),
    writeScore: (data, score) => ({ ...data, long_term_default_rate: score, average_score: score }),
    sumFields: ['month_1_default_loans', 'long_term_delinquent_loans']
  },
  {
    aliases: ['Recovery rate within 3 months', 'Recovery rate within 1 month', '3-Month Recovery Achievement'],
    fetchOffice: fetchMonth3RecoveryAchievements,
    readScore: data => firstFinite(data, ['recovery_rate_3_months', 'average_score']),
    writeScore: (data, score) => ({ ...data, recovery_rate_3_months: score, average_score: score }),
    sumFields: ['month_1_defaulted', 'recovered_3_months']
  },
  {
    aliases: ['Risk migration trends', 'Roll-Rate Control'],
    fetchOffice: fetchRollRateControl,
    readScore: data => firstFinite(data, ['score', 'average_score']),
    writeScore: (data, score) => ({ ...data, score, average_score: score }),
    sumFields: ['total_loans']
  },
  {
    aliases: ['Revenue achievement', 'Revenue Achievement'],
    fetchOffice: fetchRevenueAchievements,
    readScore: data => firstFinite(data, ['average_score', 'score']),
    writeScore: (data, score) => ({ ...data, average_score: score, score: String(score) }),
    sumFields: ['expected_revenue']
  },
  {
    aliases: ['Growth trajectory alignment', 'Growth Trajectory'],
    fetchOffice: fetchGrowthTrajectory,
    readScore: data => {
      const growth = firstFinite(data, ['mom_revenue']);
      return Number.isFinite(growth) ? growth * 100 : firstFinite(data, ['average_score', 'score']);
    },
    writeScore: (data, score) => ({ ...data, mom_revenue: score / 100, average_score: score, score }),
    sumFields: ['current_month_revenue', 'previous_month_revenue']
  },
  {
    aliases: ['Profitability contribution', 'Profitability Contribution'],
    fetchOffice: fetchProfitabilityContribution,
    readScore: data => firstFinite(data, ['average_score', 'score']),
    writeScore: (data, score) => ({ ...data, average_score: score, score: String(score) }),
    sumFields: ['company_net_contribution']
  }
];

function firstFinite(data: MetricData, fields: string[]): number {
  for (const field of fields) {
    const value = data[field];
    if (value !== null && value !== undefined && value !== '') {
      const parsed = Number.parseFloat(String(value).replace(/,/g, '').replace('%', ''));
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return NaN;
}

function getMetricConfig(kpi: string): HeadlineMetricConfig | undefined {
  return metricConfigs.find(config => config.aliases.includes(kpi));
}

export function normalizeHeadlineKpi(kpi: string): string {
  return getMetricConfig(kpi)?.aliases[0] ?? kpi;
}

export function isHeadlineKpi(kpi: string): boolean {
  return getMetricConfig(kpi) !== undefined;
}

export async function fetchOfficeHeadlineKpi(officeId: number | string, kpi: string): Promise<MetricData | null> {
  const config = getMetricConfig(kpi);
  if (!config) return null;

  const data = await config.fetchOffice(Number(officeId));
  const score = config.readScore(data);
  return Number.isFinite(score) ? config.writeScore(data, score) : data;
}

export async function fetchHeadlineKpiForOffices(
  officeIds: Array<number | string>,
  kpi: string
): Promise<MetricData | null> {
  const config = getMetricConfig(kpi);
  if (!config) return null;

  const responses = await Promise.all(officeIds.map(async officeId => {
    try {
      const data = await config.fetchOffice(Number(officeId));
      const score = config.readScore(data);
      return Number.isFinite(score) ? { data, score } : null;
    } catch (error) {
      console.error(`Failed to fetch ${kpi} data for office ${officeId}:`, error);
      return null;
    }
  }));
  const validOffices = responses.filter(
    (office): office is { data: MetricData; score: number } => office !== null
  );

  if (validOffices.length === 0) {
    const emptyResult = config.writeScore({}, Number.NaN);
    for (const [field, value] of Object.entries(emptyResult)) {
      if (typeof value === 'number' && !Number.isFinite(value)) {
        emptyResult[field] = 'NaN';
      }
    }
    return { ...emptyResult, offices_count: officeIds.length, scored_offices_count: 0 };
  }

  const averageScore = validOffices.reduce((total, office) => total + office.score, 0) / validOffices.length;
  const result = config.writeScore(validOffices[0].data, averageScore);
  result.offices_count = officeIds.length;
  result.scored_offices_count = validOffices.length;

  for (const field of config.sumFields ?? []) {
    const values = validOffices
      .map(office => firstFinite(office.data, [field]))
      .filter(Number.isFinite);
    result[field] = values.length > 0
      ? String(values.reduce((total, value) => total + value, 0))
      : undefined;
  }

  const percentagePoints = validOffices
    .map(office => firstFinite(office.data, ['percentage_point']))
    .filter(Number.isFinite);
  if (percentagePoints.length > 0) {
    result.percentage_point = String(percentagePoints.reduce((total, value) => total + value, 0) / percentagePoints.length);
  }

  return result;
}
