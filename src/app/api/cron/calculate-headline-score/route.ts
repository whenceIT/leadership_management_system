import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const BACKEND_BASE = process.env.NEXT_PUBLIC_API_BASE || 'https://smartbackend.whencefinancesystem.com/api';
const CRON_SECRET = process.env.CRON_SECRET || 'your-secret-key-here';

interface HeadlineScores {
  overallScore: number;
  institutionalAvg: number;
  headlineScores: Record<string, number>;
}

interface Office {
  id: number;
  name: string;
  province_id?: number;
  district_id?: number;
  level: 'branch' | 'district' | 'province';
}

async function fetchBackend<T>(endpoint: string, params?: Record<string, string>): Promise<T | null> {
  try {
    const url = new URL(`${BACKEND_BASE}${endpoint}`);
    if (params) {
      Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
    }
    const response = await fetch(url.toString(), {
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
    });
    if (!response.ok) return null;
    const data = await response.json();
    return data?.data ?? data ?? null;
  } catch {
    return null;
  }
}

async function fetchAllOffices(): Promise<Office[]> {
  // Try to fetch offices from backend
  const data = await fetchBackend<any[]>('/offices');
  if (!data || !Array.isArray(data)) {
    console.warn('[Cron] Could not fetch offices list, using empty array');
    return [];
  }
  
  return data.map(office => ({
    id: Number(office.id || office.office_id),
    name: office.name || office.office_name || `Office ${office.id}`,
    province_id: office.province_id ? Number(office.province_id) : undefined,
    district_id: office.district_id ? Number(office.district_id) : undefined,
    level: determineOfficeLevel(office),
  })).filter(o => !isNaN(o.id));
}

function determineOfficeLevel(office: any): 'branch' | 'district' | 'province' {
  // Determine level based on office data
  const positionId = office.position_id || office.job_position_id;
  const positionName = (office.position_name || office.job_position_name || '').toLowerCase();
  
  if (positionName.includes('province') || positionName.includes('provincial') || positionId === 2) {
    return 'province';
  }
  if (positionName.includes('district') || positionId === 3) {
    return 'district';
  }
  // Default to branch for branch managers and others
  return 'branch';
}

function toNum(val: any, fallback = 0): number {
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val === 'number') return Number.isFinite(val) ? val : fallback;
  const cleaned = String(val).replace(/,/g, '').replace(/[^0-9.\-]/g, '');
  const parsed = parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clamp100(n: number): number {
  return Math.min(100, Math.max(0, n));
}

// ... keep all the fetch functions and aggregation functions the same ...

async function fetchStaffAdequacy(officeId: number, level: string) {
  const endpoint = level === 'province' ? '/kpi-scores/staff-adequacy-province' : 
                   level === 'district' ? '/kpi-scores/staff-adequacy-district' : 
                   '/kpi-scores/staff-adequacy';
  const param = level === 'province' ? 'province_id' : level === 'district' ? 'district_id' : 'office_id';
  return fetchBackend<any>(endpoint, { [param]: String(officeId) });
}

async function fetchProductivityAchievement(officeId: number, level: string) {
  const endpoint = level === 'province' ? '/kpi-scores/productivity-achievement-province' : 
                   level === 'district' ? '/kpi-scores/productivity-achievement-district' : 
                   '/kpi-scores/productivity-achievement';
  const param = level === 'province' ? 'province_id' : level === 'district' ? 'district_id' : 'office_id';
  return fetchBackend<any>(endpoint, { [param]: String(officeId) });
}

async function fetchVacancyImpact(officeId: number, level: string) {
  const endpoint = level === 'province' ? '/kpi-scores/vacancy-impact-province' : 
                   level === 'district' ? '/kpi-scores/vacancy-impact-district' : 
                   '/kpi-scores/vacancy-impact';
  const param = level === 'province' ? 'province_id' : level === 'district' ? 'district_id' : 'office_id';
  return fetchBackend<any>(endpoint, { [param]: String(officeId) });
}

async function fetchLoanPortfolioLoad(officeId: number, level: string) {
  const endpoint = level === 'province' ? '/kpi-scores/loan-portfolio-load-province' : 
                   level === 'district' ? '/kpi-scores/loan-portfolio-load-district' : 
                   '/kpi-scores/loan-portfolio-load';
  const param = level === 'province' ? 'province_id' : level === 'district' ? 'district_id' : 'office_id';
  return fetchBackend<any>(endpoint, { [param]: String(officeId) });
}

async function fetchVolumeAchievement(officeId: number, level: string) {
  const endpoint = level === 'province' ? '/kpi-scores/volume-achievement-province' : 
                   level === 'district' ? '/kpi-scores/volume-achievement-district' : 
                   '/kpi-scores/volume-achievement';
  const param = level === 'province' ? 'province_id' : level === 'district' ? 'district_id' : 'office_id';
  return fetchBackend<any>(endpoint, { [param]: String(officeId) });
}

async function fetchCollectionEfficiency(officeId: number, level: string) {
  const endpoint = level === 'province' ? '/kpi-scores/collection-efficiency-province' : 
                   level === 'district' ? '/kpi-scores/collection-efficiency-district' : 
                   '/kpi-scores/collection-efficiency';
  const param = level === 'province' ? 'province_id' : level === 'district' ? 'district_id' : 'office_id';
  return fetchBackend<any>(endpoint, { [param]: String(officeId) });
}

async function fetchEfficiencyRatio(officeId: number, level: string) {
  const endpoint = level === 'province' ? '/kpi-scores/efficiency-ratio-province' : 
                   level === 'district' ? '/kpi-scores/efficiency-ratio-district' : 
                   '/kpi-scores/efficiency-ratio';
  const param = level === 'province' ? 'province_id' : level === 'district' ? 'district_id' : 'office_id';
  return fetchBackend<any>(endpoint, { [param]: String(officeId) });
}

async function fetchGrowthTrajectory(officeId: number, level: string) {
  const endpoint = level === 'province' ? '/kpi-scores/growth-trajectory-province' : 
                   level === 'district' ? '/kpi-scores/growth-trajectory-district' : 
                   '/kpi-scores/growth-trajectory';
  const param = level === 'province' ? 'province_id' : level === 'district' ? 'district_id' : 'office_id';
  return fetchBackend<any>(endpoint, { [param]: String(officeId) });
}

async function fetchLongTermDelinquency(officeId: number, level: string) {
  const endpoint = level === 'province' ? '/kpi-scores/long-term-delinquency-province' : 
                   level === 'district' ? '/kpi-scores/long-term-delinquency-district' : 
                   '/kpi-scores/long-term-delinquency';
  const param = level === 'province' ? 'province_id' : level === 'district' ? 'district_id' : 'office_id';
  return fetchBackend<any>(endpoint, { [param]: String(officeId) });
}

async function fetchMonth1DefaultPerformance(officeId: number, level: string) {
  const endpoint = level === 'province' ? '/kpi-scores/month1-default-rate-province' : 
                   level === 'district' ? '/kpi-scores/month1-default-rate-district' : 
                   '/kpi-scores/month1-default-rate';
  const param = level === 'province' ? 'province_id' : level === 'district' ? 'district_id' : 'office_id';
  return fetchBackend<any>(endpoint, { [param]: String(officeId) });
}

async function fetchMonth3RecoveryAchievements(officeId: number, level: string) {
  const endpoint = level === 'province' ? '/kpi-scores/month3-recovery-province' : 
                   level === 'district' ? '/kpi-scores/month3-recovery-district' : 
                   '/kpi-scores/month3-recovery';
  const param = level === 'province' ? 'province_id' : level === 'district' ? 'district_id' : 'office_id';
  return fetchBackend<any>(endpoint, { [param]: String(officeId) });
}

async function fetchPortfolioQuality(officeId: number, level: string) {
  const endpoint = level === 'province' ? '/kpi-scores/portfolio-quality-province' : 
                   level === 'district' ? '/kpi-scores/portfolio-quality-district' : 
                   '/kpi-scores/portfolio-quality';
  const param = level === 'province' ? 'province_id' : level === 'district' ? 'district_id' : 'office_id';
  return fetchBackend<any>(endpoint, { [param]: String(officeId) });
}

async function fetchProductDiversification(officeId: number, level: string) {
  const endpoint = level === 'province' ? '/kpi-scores/product-diversification-province' : 
                   level === 'district' ? '/kpi-scores/product-diversification-district' : 
                   '/kpi-scores/product-diversification';
  const param = level === 'province' ? 'province_id' : level === 'district' ? 'district_id' : 'office_id';
  return fetchBackend<any>(endpoint, { [param]: String(officeId) });
}

async function fetchProductRiskScore(officeId: number, level: string) {
  const endpoint = level === 'province' ? '/kpi-scores/product-risk-score-province' : 
                   level === 'district' ? '/kpi-scores/product-risk-score-district' : 
                   '/kpi-scores/product-risk-score';
  const param = level === 'province' ? 'province_id' : level === 'district' ? 'district_id' : 'office_id';
  return fetchBackend<any>(endpoint, { [param]: String(officeId) });
}

async function fetchRollRateControl(officeId: number, level: string) {
  const endpoint = level === 'province' ? '/kpi-scores/roll-rate-control-province' : 
                   level === 'district' ? '/kpi-scores/roll-rate-control-district' : 
                   '/kpi-scores/roll-rate-control';
  const param = level === 'province' ? 'province_id' : level === 'district' ? 'district_id' : 'office_id';
  return fetchBackend<any>(endpoint, { [param]: String(officeId) });
}

async function fetchYieldAchievements(officeId: number, level: string) {
  const endpoint = level === 'province' ? '/kpi-scores/yield-achievements-province' : 
                   level === 'district' ? '/kpi-scores/yield-achievements-district' : 
                   '/kpi-scores/yield-achievements';
  const param = level === 'province' ? 'province_id' : level === 'district' ? 'district_id' : 'office_id';
  return fetchBackend<any>(endpoint, { [param]: String(officeId) });
}

async function fetchRevenueAchievements(officeId: number, level: string) {
  const endpoint = level === 'province' ? '/kpi-scores/revenue-achievements-province' : 
                   level === 'district' ? '/kpi-scores/revenue-achievements-district' : 
                   '/kpi-scores/revenue-achievements';
  const param = level === 'province' ? 'province_id' : level === 'district' ? 'district_id' : 'office_id';
  return fetchBackend<any>(endpoint, { [param]: String(officeId) });
}

async function fetchProfitabilityContribution(officeId: number, level: string) {
  const endpoint = level === 'province' ? '/kpi-scores/profitability-contribution-province' : 
                   level === 'district' ? '/kpi-scores/profitability-contribution-district' : 
                   '/kpi-scores/profitability-contribution';
  const param = level === 'province' ? 'province_id' : level === 'district' ? 'district_id' : 'office_id';
  return fetchBackend<any>(endpoint, { [param]: String(officeId) });
}

async function fetchCashPosition(officeId: number, level: string) {
  const endpoint = level === 'province' ? '/cash-health/province' : 
                   level === 'district' ? '/cash-health/district' : 
                   '/cash-health/branch';
  const param = level === 'province' ? 'province_id' : level === 'district' ? 'district_id' : 'office_id';
  return fetchBackend<any>(endpoint, { [param]: String(officeId) });
}

// ... keep all aggregation functions the same ...

function aggregateBranchStructure(
  staff: any, productivity: any, vacancy: any, portfolio: any
) {
  const staffScore = toNum(staff?.normalized_score);
  const prodScore = toNum(productivity?.normalized_score);
  const vacScore = toNum(vacancy?.normalized_score) * 100;
  const portScore = toNum(portfolio?.score);

  const valid = [staffScore, prodScore, vacScore, portScore].filter(v => v > 0);
  const userLevelAvg = valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : 0;
  const instAvg = 90;

  return {
    userLevelAvg: clamp100(userLevelAvg),
    institutionalAvg: instAvg,
    target: '100%',
  };
}

function aggregateLCPerformance(
  volume: any, collection: any, portfolio: any, month1: any, risk: any
) {
  const volScore = toNum(volume?.normalized_score);
  const collScore = toNum(collection?.normalized_score);
  const portScore = toNum(portfolio?.normalized_score);
  const m1Score = toNum(month1?.normalized_score);
  const riskScore = toNum(risk?.normalized_score);

  const valid = [volScore, collScore, portScore, m1Score, riskScore].filter(v => v > 0);
  const userLevelAvg = valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : 0;
  const instAvg = 85;

  return {
    userLevelAvg: clamp100(userLevelAvg),
    institutionalAvg: instAvg,
    target: '≥100%',
  };
}

function aggregateLoanProducts(
  diversification: any, yieldData: any, risk: any, efficiency: any
) {
  const divScore = toNum(diversification?.normalized_score);
  const yieldScore = toNum(yieldData?.normalized_score);
  const riskScore = toNum(risk?.normalized_score);
  const effScore = toNum(efficiency?.CIR) ? (100 - Math.min(100, toNum(efficiency.CIR) * 100)) : 0;

  const valid = [divScore, yieldScore, riskScore, effScore].filter(v => v > 0);
  const userLevelAvg = valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : 0;
  const instAvg = 88;

  return {
    userLevelAvg: clamp100(userLevelAvg),
    institutionalAvg: instAvg,
    target: '100%',
  };
}

function aggregateRiskManagement(
  month1: any, longTerm: any, month3: any, rollRate: any
) {
  const m1Score = toNum(month1?.normalized_score);
  const ltScore = toNum(longTerm?.normalized_score);
  const m3Score = toNum(month3?.normalized_score);
  const rrScore = toNum(rollRate?.normalized_score);

  const valid = [m1Score, ltScore, m3Score, rrScore].filter(v => v > 0);
  const userLevelAvg = valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : 0;
  const instAvg = 82;

  return {
    userLevelAvg: clamp100(userLevelAvg),
    institutionalAvg: instAvg,
    target: '100%',
  };
}

function aggregateRevenuePerformance(
  growth: any, efficiency: any, productivity: any, revenue: any, profitability: any
) {
  const growthScore = toNum(growth?.mom_revenue) * 100 * 10;
  const effScore = toNum(efficiency?.CIR) ? (100 - Math.min(100, toNum(efficiency.CIR) * 100)) : 0;
  const prodScore = toNum(productivity?.normalized_score);
  const revScore = toNum(revenue?.average_score);
  const profScore = toNum(profitability?.score?.replace('%', '') || profitability?.average_score);

  const valid = [growthScore, effScore, prodScore, revScore, profScore].filter(v => v > 0);
  const userLevelAvg = valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : 0;
  const instAvg = 90;

  return {
    userLevelAvg: clamp100(userLevelAvg),
    institutionalAvg: instAvg,
    target: '≥100%',
  };
}

function aggregateCashLiquidity(cash: any) {
  const financials = cash?.financials || {};
  const scores = cash?.scores || {};
  const overallScore = scores.overall ?? null;
  const residualCash = toNum(financials.residual_cash);

  let userLevelAvg = 0;
  if (overallScore !== null) {
    userLevelAvg = toNum(overallScore);
  } else if (residualCash !== 0) {
    userLevelAvg = residualCash >= 0 ? 85 : 40;
  }

  const instAvg = 85;
  return {
    userLevelAvg: clamp100(userLevelAvg),
    institutionalAvg: instAvg,
    target: '≥K0',
  };
}

async function calculateHeadlineScoresForOffice(officeId: number, level: 'branch' | 'district' | 'province'): Promise<HeadlineScores> {
  const [
    staff, productivity, vacancy, portfolio, volume, collection,
    efficiency, growth, longTerm, month1, month3, portfolioQuality,
    diversification, risk, rollRate, yieldData, revenue, profitability,
    cash
  ] = await Promise.all([
    fetchStaffAdequacy(officeId, level),
    fetchProductivityAchievement(officeId, level),
    fetchVacancyImpact(officeId, level),
    fetchLoanPortfolioLoad(officeId, level),
    fetchVolumeAchievement(officeId, level),
    fetchCollectionEfficiency(officeId, level),
    fetchEfficiencyRatio(officeId, level),
    fetchGrowthTrajectory(officeId, level),
    fetchLongTermDelinquency(officeId, level),
    fetchMonth1DefaultPerformance(officeId, level),
    fetchMonth3RecoveryAchievements(officeId, level),
    fetchPortfolioQuality(officeId, level),
    fetchProductDiversification(officeId, level),
    fetchProductRiskScore(officeId, level),
    fetchRollRateControl(officeId, level),
    fetchYieldAchievements(officeId, level),
    fetchRevenueAchievements(officeId, level),
    fetchProfitabilityContribution(officeId, level),
    fetchCashPosition(officeId, level),
  ]);

  const headline1 = aggregateBranchStructure(staff, productivity, vacancy, portfolio);
  const headline2 = aggregateLCPerformance(volume, collection, portfolioQuality, month1, risk);
  const headline3 = aggregateLoanProducts(diversification, yieldData, risk, efficiency);
  const headline4 = aggregateRiskManagement(month1, longTerm, month3, rollRate);
  const headline5 = aggregateRevenuePerformance(growth, efficiency, productivity, revenue, profitability);
  const headline6 = aggregateCashLiquidity(cash);

  const headlines = [
    { name: 'Branch Structure & Staffing', ...headline1 },
    { name: 'Loan Consultant Performance', ...headline2 },
    { name: 'Loan Products & Interest Rates', ...headline3 },
    { name: 'Risk Management & Defaults', ...headline4 },
    { name: 'Revenue & Performance', ...headline5 },
    { name: 'Cash & Liquidity Management', ...headline6 },
  ];

  const userScores = headlines.map(h => h.userLevelAvg).filter(v => v > 0);
  const instScores = headlines.map(h => h.institutionalAvg).filter(v => v > 0);

  const overallScore = userScores.length ? userScores.reduce((a, b) => a + b, 0) / userScores.length : 0;
  const institutionalAvg = instScores.length ? instScores.reduce((a, b) => a + b, 0) / instScores.length : 0;

  const headlineScores: Record<string, number> = {};
  headlines.forEach(h => { headlineScores[h.name] = h.userLevelAvg; });

  return {
    overallScore: clamp100(overallScore),
    institutionalAvg: clamp100(institutionalAvg),
    headlineScores,
  };
}

async function saveCheckpoint(officeId: number, score: number, type: string) {
  try {
    const response = await fetch('https://smartbackend.whencefinancesystem.com/overall-score-checkpoint', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ office_id: officeId, score, type }),
    });
    if (response.ok) return await response.json();
    console.warn('[Cron] Checkpoint save failed:', response.statusText);
    return null;
  } catch (e) {
    console.warn('[Cron] Checkpoint save error:', e);
    return null;
  }
}

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get('authorization');
    if (!authHeader || authHeader !== `Bearer ${CRON_SECRET}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const { office_id, user_level, run_all = false } = body;

    // If run_all is true or no office_id provided, run for all offices
    if (run_all || !office_id) {
      const offices = await fetchAllOffices();
      
      if (offices.length === 0) {
        return NextResponse.json({ 
          error: 'No offices found to process',
          success: false 
        }, { status: 404 });
      }

      const results = [];
      
      for (const office of offices) {
        try {
          const { overallScore, institutionalAvg, headlineScores } = await calculateHeadlineScoresForOffice(office.id, office.level);
          const checkpointResponse = await saveCheckpoint(office.id, overallScore, office.level);
          
          results.push({
            office_id: office.id,
            office_name: office.name,
            level: office.level,
            overallScore,
            institutionalAvg,
            headlineScores,
            checkpointSaved: !!checkpointResponse,
            checkpointResponse,
            success: true,
          });
        } catch (officeError) {
          console.error(`[Cron] Error processing office ${office.id}:`, officeError);
          results.push({
            office_id: office.id,
            office_name: office.name,
            level: office.level,
            success: false,
            error: officeError instanceof Error ? officeError.message : 'Unknown error',
          });
        }
      }

      const successCount = results.filter(r => r.success).length;
      const failCount = results.length - successCount;

      return NextResponse.json({
        success: true,
        message: `Processed ${results.length} offices: ${successCount} succeeded, ${failCount} failed`,
        results,
        summary: {
          total: results.length,
          succeeded: successCount,
          failed: failCount,
        },
      });
    }

    // Single office mode (backward compatible)
    if (!office_id) {
      return NextResponse.json({ error: 'office_id is required' }, { status: 400 });
    }

    const officeId = Number(office_id);
    if (isNaN(officeId)) {
      return NextResponse.json({ error: 'Invalid office_id' }, { status: 400 });
    }

    const level = (user_level as 'branch' | 'district' | 'province') || 'branch';
    const { overallScore, institutionalAvg, headlineScores } = await calculateHeadlineScoresForOffice(officeId, level);
    const checkpointResponse = await saveCheckpoint(officeId, overallScore, level);

    return NextResponse.json({
      success: true,
      overallScore,
      institutionalAvg,
      headlineScores,
      checkpointSaved: !!checkpointResponse,
      checkpointResponse,
      message: `Calculated and saved overall score: ${overallScore}% for office ${officeId} (${level})`,
    });

  } catch (error) {
    console.error('[Cron] Calculate headline score error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    endpoint: '/api/cron/calculate-headline-score',
    method: 'POST',
    auth: 'Bearer CRON_SECRET',
    description: 'Calculates headline scores for all offices (branch, district, province) or a single office. Auto-detects level from office data.',
    modes: {
      runAll: { run_all: true },
      singleOffice: { office_id: 'number', user_level: '"branch" | "district" | "province" (optional)' },
    },
    sixHeadlineCategories: [
      'Branch Structure & Staffing',
      'Loan Consultant Performance',
      'Loan Products & Interest Rates',
      'Risk Management & Defaults',
      'Revenue & Performance',
      'Cash & Liquidity Management'
    ],
    dataSources: [
      'staff-adequacy', 'productivity-achievement', 'vacancy-impact',
      'loan-portfolio-load', 'volume-achievement', 'collection-efficiency',
      'efficiency-ratio', 'growth-trajectory', 'long-term-delinquency',
      'month1-default-rate', 'month3-recovery', 'portfolio-quality',
      'product-diversification', 'product-risk-score', 'roll-rate-control',
      'yield-achievements', 'revenue-achievements', 'profitability-contribution',
      'cash-health/branch|district|province'
    ]
  });
}