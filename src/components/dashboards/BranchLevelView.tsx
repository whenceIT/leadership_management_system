'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useOffice } from '@/hooks/useOffice';
import { useProvince } from '@/hooks/useProvince';
import { useDistrict } from '@/hooks/useDistrict';
import { useUserPosition } from '@/hooks/useUserPosition';
import { calculateCashPositionScore } from './InstitutionalHealthSummary';
import { KPIStatus, KPITrend } from '@/types/dashboard';

// Import all provincial service functions (we'll reuse them for branch level)
import { fetchStaffAdequacyPerformance } from '@/services/StaffAdequacyService';
import { fetchProductivityAchievement } from '@/services/ProductivityAchievementService';
import { fetchVacancyImpact } from '@/services/VacancyImpactService';
import { fetchLoanPortfolioLoad } from '@/services/LoanPortfolioLoadService';
import { fetchVolumeAchievement } from '@/services/VolumeAchievementService';
import { fetchPortfolioQuality } from '@/services/PortfolioQualityService';
import { fetchMonth1DefaultPerformance } from '@/services/Month1DefaultPerformanceService';
import { fetchCollectionEfficiency } from '@/services/CollectionEfficiencyService';
import { fetchProductRiskScore } from '@/services/ProductRiskScoreService';
import { fetchProductDiversification } from '@/services/ProductDiversificationService';
import { fetchYieldAchievements } from '@/services/YieldAchievementsService';
import { fetchEfficiencyRatio } from '@/services/EfficiencyRatioService';
import { fetchLongTermDelinquency } from '@/services/LongTermDelinquencyService';
import { fetchMonth3RecoveryAchievements } from '@/services/Month3RecoveryAchievementsService';
import { fetchRollRateControl } from '@/services/RollRateControlService';
import { fetchGrowthTrajectory } from '@/services/GrowthTrajectoryService';
import { fetchRevenueAchievements } from '@/services/RevenueAchievementsService';
import { fetchProfitabilityContribution } from '@/services/ProfitabilityContributionService';
import { fetchCashHealthOffice } from '@/services/CashPositionService';
import { fetchOfficeHeadlineKpi, normalizeHeadlineKpi } from '@/services/HeadlineKpiRollupService';
import { ConsultantLevelView } from './ConsultantLevelView';
import { KpiSummaryHeader } from './KpiSummaryHeader';
import { calculateStaffAdequacyScore, getActualLCs } from '@/lib/staffing';
import { getOfficeNameById } from '@/hooks/useOffice';
import { fetchOfficeUsers } from '@/services/OfficeUserService';

interface BranchLevelViewProps {
  selectedKPI: string;
  selectedProvince: number;
  selectedDistrict: number | string | null;
  userLevel: 'institution' | 'province' | 'district' | 'branch' | 'consultant';
  onBranchClick: (branchId: number) => void;
  onBack: () => void;
  cashPositionData?: any;
}

export function BranchLevelView({ selectedKPI, selectedProvince, selectedDistrict, userLevel, onBranchClick, onBack }: BranchLevelViewProps) {
  const { getOfficesByProvince, getOfficesByDistrict } = useOffice();
  const { getProvinceName } = useProvince();
  const { getDistrictName } = useDistrict();
  const { user } = useUserPosition();
  const provinceName = getProvinceName(selectedProvince);
  const districtName = selectedDistrict ? getDistrictName(typeof selectedDistrict === 'string' ? parseInt(selectedDistrict) : selectedDistrict) : null;
  const [branchData, setBranchData] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedBranchForDrill, setSelectedBranchForDrill] = useState<number | null>(null);
  const [showKpiInfo, setShowKpiInfo] = useState<boolean>(false);
  const [verdictPopup, setVerdictPopup] = useState<{ branchName: string; verdict: string; reason: string; financials?: any; scores?: any } | null>(null);

  const userBranchId = useMemo(() => {
    if (!user) return null;
    const id = user.office_id || user.officeId;
    return id ? Number(id) : null;
  }, [user]);

  useEffect(() => {
    if (userLevel === 'branch' && userBranchId && !selectedBranchForDrill) {
      setSelectedBranchForDrill(userBranchId);
    }
  }, [userLevel, userBranchId, selectedBranchForDrill]);

  // Memoize branches to prevent infinite re-renders
  // Filter by district if selected, otherwise by province
  const branches = useMemo(() => {
    if (selectedDistrict) {
      return getOfficesByDistrict(selectedDistrict);
    }
    return getOfficesByProvince(selectedProvince);
  }, [selectedProvince, selectedDistrict, getOfficesByProvince, getOfficesByDistrict]);

  // Fetch branch data for the selected KPI
  useEffect(() => {
    // Skip if no branches or no KPI selected
    if (!selectedKPI || branches.length === 0) return;
    
    const fetchBranchData = async () => {
      setLoading(true);
      setError(null);
      const newBranchData: Record<string, any> = {};

      try {
        for (const branch of branches) {
          try {
            const branchId = String(branch.id);
            let data: any = null;
            const headlineKpiData = await fetchOfficeHeadlineKpi(branch.id, selectedKPI);

            if (headlineKpiData) {
              data = headlineKpiData;
            } else switch(selectedKPI) {
              case 'Staff Adequacy Score': {
                const [staffAdequacyData, officeUsersData] = await Promise.all([
                  fetchStaffAdequacyPerformance(parseInt(branchId)),
                  fetchOfficeUsers(branch.id)
                ]);
                data = {
                  ...staffAdequacyData,
                  normalized_score: calculateStaffAdequacyScore(
                    officeUsersData.users.length,
                    branch.branchCapacity
                  )
                };
                break;
              }
              case 'Productivity Achievement':
              case 'Productivity Achievement Score':
                data = await fetchProductivityAchievement(parseInt(branchId));
                break;
              case 'Volume Achievement': {
                const [volumeAchievementData, staffAdequacyData] = await Promise.all([
                  fetchVolumeAchievement(parseInt(branchId)),
                  fetchStaffAdequacyPerformance(parseInt(branchId))
                ]);
                data = {
                  ...volumeAchievementData,
                  total_staff: staffAdequacyData.total_staff
                };
                break;
              }
              case 'Vacancy Impact': {
                const [vacancyImpactData, staffAdequacyData] = await Promise.all([
                  fetchVacancyImpact(parseInt(branchId)),
                  fetchStaffAdequacyPerformance(parseInt(branchId))
                ]);
                data = {
                  ...vacancyImpactData,
                  total_staff: staffAdequacyData.total_staff
                };
                break;
              }
              case 'Portfolio Quality Score':
                data = await fetchPortfolioQuality(parseInt(branchId));
                break;
              case 'Vetting compliance':
                data = await fetchProductRiskScore(parseInt(branchId));
                break;
              case 'Collection Efficiency':
                data = await fetchCollectionEfficiency(parseInt(branchId));
                break;
              case 'Yield Achievement':
                data = await fetchYieldAchievements(parseInt(branchId));
                break;
              case 'Product diversification':
                data = await fetchProductDiversification(parseInt(branchId));
                break;
              case 'Product Risk Score':
                data = await fetchProductRiskScore(parseInt(branchId));
                break;
              case 'Month-1 Default Performance':
                data = await fetchMonth1DefaultPerformance(parseInt(branchId));
                break;
              case '3-Month Recovery Achievement':
                data = await fetchMonth3RecoveryAchievements(parseInt(branchId));
                break;
              case 'Roll-Rate Control':
                data = await fetchRollRateControl(parseInt(branchId));
                break;
              case 'Long-Term Delinquency Risk':
                data = await fetchLongTermDelinquency(parseInt(branchId));
                break;
              case 'Revenue Achievement':
                data = await fetchRevenueAchievements(parseInt(branchId));
                break;
              case 'Efficiency Ratio (CIR)':
                data = await fetchEfficiencyRatio(parseInt(branchId));
                break;
              case 'Profitability Contribution':
                data = await fetchProfitabilityContribution(parseInt(branchId));
                break;
              case 'Growth Trajectory':
                data = await fetchGrowthTrajectory(parseInt(branchId));
                break;
              case 'Cash Position Score':
                data = await fetchCashHealthOffice(parseInt(branchId));
                break;
              case 'Portfolio Load Balance': {
                const [portfolioLoadData, staffAdequacyData] = await Promise.all([
                  fetchLoanPortfolioLoad(parseInt(branchId)),
                  fetchStaffAdequacyPerformance(parseInt(branchId))
                ]);
                data = {
                  ...portfolioLoadData,
                  total_staff: staffAdequacyData.total_staff
                };
                break;
              }
            }
            newBranchData[branchId] = data;
          } catch (err) {
            console.error(`Error fetching data for branch ${branch.id}:`, err);
          }
        }
        setBranchData(newBranchData);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to fetch branch data');
      } finally {
        setLoading(false);
      }
    };

    fetchBranchData();
  }, [selectedKPI, branches]);

  // Helper functions to calculate trend and status
  const getTrendBadge = (trend: '↑' | '↓' | '→') => {
    if (trend === '↑') return 'text-green-600 dark:text-gray-600 text-lg font-bold';
    if (trend === '↓') return 'text-red-600 dark:text-gray-600 text-lg font-bold';
    return 'text-orange-500 dark:text-gray-600 text-lg font-bold';
  };

  const getStatusBadge = (status: KPIStatus) => {
    switch (status) {
      case 'good': return 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300';
      case 'warning': return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300';
      case 'moderate': return 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300';
      case 'bad': return 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300';
      case 'critical': return 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300';
      case 'excellent': return 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300';
    }
  };

  const getVarianceColor = (variance: string) => {
    if (variance.startsWith('+')) return 'text-red-600 dark:text-red-400 font-semibold';
    if (variance.startsWith('-')) return 'text-green-600 dark:text-green-400 font-semibold';
    return 'text-gray-600 dark:text-gray-400';
  };

  const formatCurrency = (value: number | null | undefined): string => {
    if (value === undefined || value === null) return '--';
    return new Intl.NumberFormat('en-ZM', { style: 'currency', currency: 'ZMW', maximumFractionDigits: 0 }).format(value);
  };

  const getCashScoreBadge = (scores: any): React.ReactNode => {
    const overallScore = scores?.overall;
    const status = scores?.status;
    if (overallScore === undefined || overallScore === null) return <span className="text-gray-400">--</span>;
    let colorClass = 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300';
    if (status === 'GREEN' || (status === undefined && overallScore >= 80)) {
      colorClass = 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300';
    } else if (status === 'AMBER' || (status === undefined && overallScore >= 60)) {
      colorClass = 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300';
    } else {
      colorClass = 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300';
    }
    return (
      <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${colorClass}`}>
        {overallScore}
      </span>
    );
  };

  // Helper function to extract KPI value from data
  const getKPIValue = (data: any, selectedKPI: string): { current: string; target: string; variance: string; trend: KPITrend; status: KPIStatus; actualLcs: number; totalStaff: number } => {
    // Default values
    let current = '--';
    let target = '100%';
    let variance = '--';
    let trend: '↑' | '↓' | '→' = '→';
    let status: KPIStatus = 'warning';
    let actualLcs = 0;
    let totalStaff = 0;

    if (!data) return { current, target, variance, trend, status, actualLcs, totalStaff };

    totalStaff = data.total_staff || 0;
    actualLcs = data.actual_lcs || 0;

    // Extract values based on KPI type
    if (selectedKPI === 'Staff Adequacy Score') {
      const score = Number.parseFloat(String(data.normalized_score));
      target = '100%';
      if (Number.isFinite(score)) {
        current = `${score.toFixed(2)}%`;
        variance = `${(score - 100).toFixed(2)}%`;
        trend = score >= 90 ? '↑' : score >= 70 ? '→' : '↓';
        status = score >= 90 ? 'good' : score >= 70 ? 'warning' : 'critical';
      }
    } else if (selectedKPI === 'Productivity Achievement' || selectedKPI === 'Productivity Achievement Score') {
      const score = Number.parseFloat(String(data.normalized_score));
      target = '100%';
      if (Number.isFinite(score)) {
        current = `${score.toFixed(2)}%`;
        variance = `${(score - 100).toFixed(2)}%`;
        trend = score >= 90 ? '↑' : score >= 70 ? '→' : '↓';
        status = score >= 90 ? 'good' : score >= 70 ? 'warning' : 'critical';
      }
    } else if (selectedKPI === 'Vacancy Impact') {
      current = data.normalized_score ? `${(parseFloat(data.normalized_score) * 100).toFixed(2)}%` : '--';
      target = '0%';
      if (data.normalized_score) {
        const score = parseFloat(data.normalized_score) * 100;
        variance = `${(score - 0).toFixed(2)}%`;
        trend = score <= 10 ? '↑' : score <= 20 ? '→' : '↓';
        status = score <= 10 ? 'good' : score <= 20 ? 'warning' : 'critical';
      }
    } else if (selectedKPI === 'Portfolio Load Balance') {
      const score = Number.parseFloat(String(data.score));
      target = '100%';
      if (Number.isFinite(score)) {
        current = `${score.toFixed(2)}%`;
        variance = `${(score - 100).toFixed(2)}%`;
        trend = score >= 90 ? '↑' : score >= 70 ? '→' : '↓';
        status = score >= 90 ? 'good' : score >= 70 ? 'warning' : 'critical';
      }
    } else if (selectedKPI === 'Volume Achievement') {
      const normalizedScore = data.normalized_score == null
        ? NaN
        : Number.parseFloat(String(data.normalized_score));
      const totalDisbursement = data.total_disbursement == null
        ? NaN
        : Number.parseFloat(String(data.total_disbursement));
      const targetValue = Number.parseFloat(String(data.branch_target || '420000'));
      const score = Number.isFinite(normalizedScore)
        ? normalizedScore
        : Number.isFinite(totalDisbursement) && Number.isFinite(targetValue) && targetValue > 0
          ? totalDisbursement / targetValue * 100
          : NaN;
      target = data.branch_target ? `≥${parseFloat(data.branch_target).toLocaleString()}` : '≥420000';
      if (Number.isFinite(score)) {
        current = `${score.toFixed(2)}%`;
        variance = `${(score - 100).toFixed(2)}%`;
        trend = score >= 90 ? '↑' : score >= 70 ? '→' : '↓';
        status = score >= 90 ? 'good' : score >= 70 ? 'warning' : 'critical';
      }
    } else if (selectedKPI === 'Portfolio quality' || selectedKPI === 'Portfolio Quality Score') {
      const score = Number.parseFloat(String(data.PAR ?? data.average_score ?? data.score));
      current = Number.isFinite(score) ? `${score.toFixed(2)}%` : '--';
      target = '≤5%';
      if (Number.isFinite(score)) {
        variance = `${(score - 5).toFixed(2)}%`;
        trend = score <= 5 ? '↑' : score <= 10 ? '→' : '↓';
        status = score <= 5 ? 'good' : score <= 10 ? 'warning' : 'critical';
      }
    } else if (selectedKPI === 'Default contribution' || selectedKPI === 'Default rate (branch, province, institutional)' || selectedKPI === 'Month-1 Default Performance') {
      const score = Number.parseFloat(String(data.month_1_default_rate ?? data.average_month_1_default_rate ?? data.average_score));
      current = Number.isFinite(score) ? `${score.toFixed(2)}%` : '--';
      target = '≤15%';
      if (Number.isFinite(score)) {
        variance = `${(score - 15).toFixed(2)}%`;
        trend = score <= 15 ? '↑' : score <= 20 ? '→' : '↓';
        status = score <= 15 ? 'good' : score <= 20 ? 'warning' : 'critical';
      }
    } else if (selectedKPI === 'Collections efficiency') {
      current = data.benchmark ? `${parseFloat(data.benchmark).toFixed(2)}%` : '--';
      target = '≥75%';
      if (data.benchmark) {
        const score = parseFloat(data.benchmark);
        variance = `${(score - 75).toFixed(2)}%`;
        trend = score >= 75 ? '↑' : score >= 65 ? '→' : '↓';
        status = score >= 75 ? 'good' : score >= 65 ? 'warning' : 'critical';
      }
    } else if (selectedKPI === 'Vetting compliance' || selectedKPI === 'Product risk contribution' || selectedKPI === 'Product Risk Score') {
      const score = Number.parseFloat(String(data.defaulted_rate ?? data.average_score));
      current = Number.isFinite(score) ? `${score.toFixed(2)}` : '--';
      target = '≤1.0';
      if (Number.isFinite(score)) {
        variance = `${(score - 1.0).toFixed(2)}`;
        trend = score <= 1.0 ? '↑' : score <= 1.5 ? '→' : '↓';
        status = score <= 1.0 ? 'good' : score <= 1.5 ? 'warning' : 'critical';
      }
    } else if (selectedKPI === 'Product distribution mix' || selectedKPI === 'Product diversification') {
      const score = Number.parseFloat(String(data.HHI ?? data.average_HHI));
      current = Number.isFinite(score) ? `${score.toFixed(3)}` : '--';
      target = 'HHI < 0.3';
      if (Number.isFinite(score)) {
        variance = `${(score - 0.3).toFixed(3)}`;
        trend = score < 0.3 ? '↑' : score < 0.4 ? '→' : '↓';
        status = score < 0.3 ? 'good' : score < 0.4 ? 'warning' : 'critical';
      }
    } else if (selectedKPI === 'Revenue yield per product' || selectedKPI === 'Yield Achievement') {
      const score = Number.parseFloat(String(data.effective_interest_rate ?? data.average_score));
      current = Number.isFinite(score) ? `${score.toFixed(2)}%` : '--';
      target = data.target || '≥38.2%';
      if (Number.isFinite(score)) {
        const targetValue = parseFloat(data.target || '38.2');
        variance = `${(score - targetValue).toFixed(2)}%`;
        trend = score >= targetValue ? '↑' : score >= targetValue * 0.9 ? '→' : '↓';
        status = score >= targetValue ? 'good' : score >= targetValue * 0.9 ? 'warning' : 'critical';
      }
    } else if (selectedKPI === 'Efficiency Ratio (CIR)' || selectedKPI === 'Margin alignment with strategy' || selectedKPI === 'Cost-to-income ratios') {
      const rawCir = Number.parseFloat(String(data.CIR));
      const score = Number.isFinite(rawCir)
        ? rawCir * 100
        : Number.parseFloat(String(data.average_score ?? data.score));
      current = Number.isFinite(score) ? `${score.toFixed(2)}%` : '--';
      target = data.target || '≤55%';
      if (Number.isFinite(score)) {
        const targetValue = parseFloat(data.target || '55');
        variance = `${(score - targetValue).toFixed(2)}%`;
        trend = score <= targetValue ? '↑' : score <= targetValue * 1.1 ? '→' : '↓';
        status = score <= targetValue ? 'good' : score <= targetValue * 1.1 ? 'warning' : 'critical';
      }
    } else if (selectedKPI === 'Default aging analysis' || selectedKPI === 'Long-Term Delinquency Risk') {
      const score = Number.parseFloat(String(data.long_term_default_rate ?? data.average_score));
      current = Number.isFinite(score) ? `${score.toFixed(2)}%` : '--';
      target = data.target || '≤43.95%';
      if (Number.isFinite(score)) {
        const targetValue = parseFloat(data.target || '43.95');
        variance = `${(score - targetValue).toFixed(2)}%`;
        trend = score <= targetValue ? '↑' : score <= targetValue * 1.1 ? '→' : '↓';
        status = score <= targetValue ? 'good' : score <= targetValue * 1.1 ? 'warning' : 'critical';
      }
    } else if (selectedKPI === 'Recovery rate within 1 month' || selectedKPI === 'Recovery rate within 3 months' || selectedKPI === '3-Month Recovery Achievement') {
      const score = Number.parseFloat(String(data.recovery_rate_3_months ?? data.average_score));
      current = Number.isFinite(score) ? `${score.toFixed(2)}%` : '--';
      target = '≥100%';
      if (Number.isFinite(score)) {
        variance = `${(score - 100).toFixed(2)}%`;
        trend = score >= 100 ? '↑' : score >= 90 ? '→' : '↓';
        status = score >= 100 ? 'good' : score >= 90 ? 'warning' : 'critical';
      }
    } else if (selectedKPI === 'Risk migration trends' || selectedKPI === 'Roll-Rate Control') {
      const score = Number.parseFloat(String(data.score ?? data.average_score));
      current = Number.isFinite(score) ? `${score.toFixed(2)}%` : '--';
      target = '≤20%';
      if (Number.isFinite(score)) {
        variance = `${(score - 20).toFixed(2)}%`;
        trend = score <= 20 ? '↑' : score <= 30 ? '→' : '↓';
        status = score <= 20 ? 'good' : score <= 30 ? 'warning' : 'critical';
      }
     } else if (selectedKPI === 'Growth trajectory alignment' || selectedKPI === 'Growth Trajectory') {
       const rawGrowth = Number.parseFloat(String(data.mom_revenue));
       const score = Number.isFinite(rawGrowth)
         ? rawGrowth * 100
         : Number.parseFloat(String(data.average_score ?? data.score));
       current = Number.isFinite(score) ? `${score.toFixed(2)}%` : '--';
       target = '≥2.5% MoM growth';
       if (Number.isFinite(score)) {
         variance = `${score.toFixed(2)}%`;
         trend = score >= 2.5 ? '↑' : score >= 0 ? '→' : '↓';
         status = score >= 2.5 ? 'good' : score >= 0 ? 'warning' : 'critical';
       }
     } else if (selectedKPI === 'Institutional average performance') {
      current = data.normalized_score ? `${parseFloat(data.normalized_score).toFixed(2)}%` : '--';
      target = '≥100%';
      if (data.normalized_score) {
        const score = parseFloat(data.normalized_score);
        variance = `${(score - 100).toFixed(2)}%`;
        trend = score >= 100 ? '↑' : score >= 90 ? '→' : '↓';
        status = score >= 100 ? 'good' : score >= 90 ? 'warning' : 'critical';
      }
     } else if (selectedKPI === 'Revenue achievement' || selectedKPI === 'Revenue Achievement') {
       const score = Number.parseFloat(String(data.average_score ?? data.score));
       current = Number.isFinite(score) ? `${score.toFixed(2)}%` : '--';
       target = data.target || '≥100%';
       if (Number.isFinite(score)) {
         const targetValue = parseFloat(data.target || '100');
         variance = `${(score - targetValue).toFixed(2)}%`;
         trend = score >= targetValue ? '↑' : score >= targetValue * 0.9 ? '→' : '↓';
         status = score >= targetValue ? 'good' : score >= targetValue * 0.9 ? 'warning' : 'critical';
       }
     } else if (selectedKPI === 'Profitability contribution' || selectedKPI === 'Profitability Contribution') {
       const score = Number.parseFloat(String(data.score ?? data.average_score).replace('%', ''));
       current = Number.isFinite(score) ? `${score.toFixed(2)}%` : '--';
       target = data.target || '≥ institutional avg';
       if (Number.isFinite(score)) {
         const targetValue = parseFloat(data.target || '100');
         variance = `${(score - targetValue).toFixed(2)}%`;
         trend = score >= 90 ? '↑' : score >= 70 ? '→' : '↓';
         status = score >= 90 ? 'good' : score >= 70 ? 'warning' : 'critical';
       }
     } else if (selectedKPI === 'Cash Position Score') {
       const financials = data.financials || {};
       const scores = data.scores || {};
       const apiScore = scores.overall ?? data.cash_position_score ?? data.score ?? data.average_score;
       const netCashPosition = financials.net_cash_position ?? data.net_cash_position;
       const residualCash = financials.residual_cash;
       const hasScore = apiScore !== undefined && apiScore !== null && !Number.isNaN(Number(apiScore));

       if (hasScore) {
         const score = Number(apiScore);
         current = `${score.toFixed(2)}%`;
         target = '≥80%';
         variance = `${(score - 100).toFixed(2)}%`;
         trend = score >= 90 ? '↑' : score >= 70 ? '→' : '↓';
         status = score >= 90 ? 'good' : score >= 70 ? 'warning' : 'critical';
       }

       if (!hasScore && netCashPosition != null) {
         current = `K${netCashPosition.toLocaleString()}`;
         target = '≥K0';
         variance = `${netCashPosition >= 0 ? '+' : '-'}K${Math.abs(netCashPosition).toLocaleString()}`;
         trend = netCashPosition >= 0 ? '↑' : '↓';
         status = netCashPosition >= 0 ? 'good' : 'critical';
       }
     }
    return { current, target, variance, trend, status, actualLcs, totalStaff };
  };

  if (error) {
    return (
      <div className="text-red-600 dark:text-red-400 py-8 text-center">
        Error: {error}
      </div>
    );
  }

  if (selectedBranchForDrill) {
    return (
      <ConsultantLevelView
        officeId={selectedBranchForDrill}
        selectedKPI={selectedKPI}
        onBack={() => setSelectedBranchForDrill(null)}
      />
    );
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <div className="relative">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-blue-200 dark:border-blue-800"></div>
          <div className="absolute top-0 left-0 animate-spin rounded-full h-12 w-12 border-4 border-transparent border-t-blue-500 border-r-blue-500" style={{ animationDirection: 'reverse', animationDuration: '1s' }}></div>
        </div>
        <span className="mt-4 text-gray-600 dark:text-gray-300 animate-pulse">Loading branch data...</span>
      </div>
    );
  }

  // Function to extract numeric value from KPI string for sorting
  const getNumericKPIValue = (kpiString: string): number => {
    // Extract numeric value from strings like "95.5%", "1.2", "K123456"
    const match = kpiString.match(/[\d.]+/);
    return match ? parseFloat(match[0]) : 0;
  };

  // Calculate Province Avg by summing Branch Avg values
  const calculateProvinceAvg = () => {
    let total = 0;
    let count = 0;
    
    branches.forEach(branch => {
      const data = branchData[branch.id];
      const kpiValue = getKPIValue(data, selectedKPI);
      const numericValue = getNumericKPIValue(kpiValue.current);
      
      if (kpiValue.current !== '--' && Number.isFinite(numericValue)) {
        total += numericValue;
        count++;
      }
    });
    
    if (count === 0) return '--';
    
    const average = total / count;
    
    // Determine the format based on selected KPI
    if (selectedKPI === 'Product distribution mix') {
      return `${average.toFixed(3)}`; // HHI format
    } else if (selectedKPI === 'Vetting compliance' || selectedKPI === 'Product risk contribution') {
      return `${average.toFixed(2)}`; // Decimal format
    } else if (selectedKPI === 'Branch revenue') {
      return `K${average.toLocaleString()}`; // Currency format
    } else {
      return `${average.toFixed(2)}%`; // Percentage format
    }
  };

   // Sort branches by Branch Avg (descending)
   const sortedBranches = [...branches].sort((a, b) => {
     if (selectedKPI === 'Cash Position Score') {
       const dataA = branchData[a.id];
       const dataB = branchData[b.id];
       const cashA = dataA?.financials?.residual_cash ?? dataA?.totalCashBalance ?? 0;
       const cashB = dataB?.financials?.residual_cash ?? dataB?.totalCashBalance ?? 0;
       return cashB - cashA;
     }
    const dataA = branchData[a.id];
    const dataB = branchData[b.id];
    
    const kpiValueA = getKPIValue(dataA, selectedKPI);
    const kpiValueB = getKPIValue(dataB, selectedKPI);
    
    const numericValueA = getNumericKPIValue(kpiValueA.current);
    const numericValueB = getNumericKPIValue(kpiValueB.current);
    
    // For KPIs where lower values are better, invert the comparison
    const lowerIsBetterKPIs = [
      'Portfolio quality',
      'Default contribution',
      'Default rate (branch, province, institutional)',
      'Vetting compliance',
      'Product risk contribution',
      'Product distribution mix',
      'Margin alignment with strategy',
      'Cost-to-income ratios',
      'Default aging analysis',
      'Risk migration trends',
      'Vacancy Impact'
    ];
    
    if (lowerIsBetterKPIs.includes(normalizeHeadlineKpi(selectedKPI))) {
      return numericValueA - numericValueB;
    }
    
    return numericValueB - numericValueA;
  });

  const provinceAvg = calculateProvinceAvg();

  if (error) {
    return (
      <div className="text-red-600 dark:text-red-400 py-8 text-center">
        Error: {error}
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center mb-4 relative">
        <button
          onClick={onBack}
          className="text-blue-500 hover:text-blue-600 dark:text-blue-400 dark:hover:text-blue-300 mr-4 p-2 rounded-full hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-all duration-200 transform hover:scale-105"
          title="Back"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <div className="flex-1">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
            Branches in {districtName ? `${districtName}, ` : ''}{provinceName}
          </h3>
          <div className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            District Average: <span className="font-semibold text-blue-600 dark:text-blue-400">{provinceAvg}</span>
          </div>
          <KpiSummaryHeader kpi={selectedKPI} onInfoClick={() => setShowKpiInfo(!showKpiInfo)} showInfo={showKpiInfo} />
        </div>
        {showKpiInfo && (
          <div className="absolute top-0 -translate-y-1/2 left-1/2 -translate-x-1/2 mt-2 w-80 max-w-sm bg-white dark:bg-gray-800 rounded-lg shadow-xl border border-gray-200 dark:border-gray-700 p-4 z-[100] transform transition-all duration-200">
            <div className="flex items-start">
              <div className="flex-1">
                <h4 className="font-semibold text-gray-900 dark:text-white mb-2 text-sm">{selectedKPI}</h4>
                {selectedKPI === 'Staff Adequacy Score' ? (
                  <div className="text-sm text-gray-600 dark:text-gray-400 space-y-2">
                    <p><strong>Parameter:</strong> Branch Structure & Staffing</p>
                    <p><strong>Formula:</strong> Current LCs / Optimal LCs (capped at 100%)</p>
                    <p><strong>Target:</strong> 100% (10-12 LCs)</p>
                    <p><strong>Weight:</strong> 25% (22pp Contribution)</p>
                    <p><strong>How the score works:</strong></p>
                    <ul className="list-disc list-inside mt-1 space-y-1 text-xs">
                      <li>If Current &ge; Optimal: 100%</li>
                      <li>If Current &lt; Optimal: (Current / Optimal) &times; 100</li>
                    </ul>
                    <p><strong>Drill Context:</strong> Branch-level staffing adequacy showing actual LCs vs optimal capacity for this branch.</p>
                  </div>
                ) : selectedKPI === 'Cash Position Score' ? (
                  <div className="text-sm text-gray-600 dark:text-gray-400 space-y-2">
                    <p><strong>Target Cash Balance:</strong> K100,000</p>
                    <p><strong>Formula:</strong> Score = 100 - (shortfall ÷ 10,000) × 50 for balances K10,000-K20,000</p>
                    <p><strong>Thresholds:</strong> 
                      <ul className="list-disc list-inside mt-1 space-y-1 text-xs">
                        <li>Below K10,000: Critical</li>
                        <li>K10,000-K20,000: Bad</li>
                        <li>K20,000-K30,000: Good</li>
                        <li>K30,000-K50,000: Excellent </li>
                        <li>Above K50,000: Risky</li>
                      </ul>
                    </p>
                    <p><strong>Sorting:</strong> Sorted by total cash balance descending (highest cash first)</p>
                  </div>
                ) : (
                  <p className="text-sm text-gray-600 dark:text-gray-400">KPI information not available for this metric.</p>
                )}
              </div>
              <button
                onClick={() => setShowKpiInfo(false)}
                className="ml-2 p-1 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-all duration-200"
                title="Close"
              >
                <svg className="w-4 h-4 text-gray-500 dark:text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>
        )}
      </div>
      
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
          <thead className="bg-gray-50 dark:bg-gray-900">
            <tr>
              {selectedKPI === 'Cash Position Score' ? (
                <>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Offices</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Residual Cash</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Net Cash Position</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Min Loan Target</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Defaults</th>
                   <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">irregular costs</th>
                   <th className="px-4 py-2 text-center text-xs font-medium text-gray-500 uppercase">Overall Score</th>
                   <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Reason</th>
                   <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Details</th>
                </>
              ) : selectedKPI === 'Volume Achievement' ? (
                <>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Branch</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Total Staff</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Total Disbursed</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Target</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Score</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Variance</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Trend</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                </>
              ) : (
                <>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Branch</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Score</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Staff Count</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Target</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Variance</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Trend</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                </>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
             {sortedBranches.map((branch) => {
               const data = branchData[branch.id];
               const kpiValue = getKPIValue(data, selectedKPI);
               const isProductivityAchievement = selectedKPI === 'Productivity Achievement' || selectedKPI === 'Productivity Achievement Score';
               const staffCount =
                 selectedKPI === 'Staff Adequacy Score' || selectedKPI === 'Vacancy Impact' || selectedKPI === 'Portfolio Load Balance'
                   ? data?.total_staff ?? '--'
                   : selectedKPI === 'Volume Achievement'
                     ? data?.total_staff ?? branch.user_count ?? '--'
                     : isProductivityAchievement
                       ? data?.consultant_count ?? branch.user_count ?? '--'
                       : branch.user_count > 0 ? branch.user_count : '--';
               const reportedDisbursement = data?.total_disbursement == null
                 ? NaN
                 : Number.parseFloat(String(data.total_disbursement));
               const volumeScore = Number.parseFloat(kpiValue.current);
               const volumeTarget = Number.parseFloat(String(data?.branch_target ?? '420000'));
               const totalDisbursement = Number.isFinite(reportedDisbursement)
                 ? reportedDisbursement
                 : Number.isFinite(volumeScore) && Number.isFinite(volumeTarget) && volumeTarget > 0
                   ? volumeScore / 100 * volumeTarget
                   : null;
               
                 let rowBg = '';
                 if (selectedKPI === 'Cash Position Score' && data?.financials) {
                   const cashBalance = data.financials.residual_cash || 0;
                   if (cashBalance >= 50000) {
                     rowBg = 'bg-green-50 dark:bg-green-900/20';
                   } else if (cashBalance >= 30000) {
                     rowBg = 'bg-yellow-50 dark:bg-yellow-900/20';
                   } else if (cashBalance >= 10000) {
                     rowBg = 'bg-orange-50 dark:bg-orange-900/20';
                   } else {
                     rowBg = 'bg-red-50 dark:bg-red-900/20';
                   }
                 }

                 return (
                 <tr 
                        key={branch.id} 
                        className={`hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer ${rowBg}`}
                        onClick={() => {
                          onBranchClick(Number(branch.id));
                          setSelectedBranchForDrill(Number(branch.id));
                        }}
                      >
                         {selectedKPI === 'Cash Position Score' ? (
                           <>
                             <td className="px-4 py-2 text-sm font-medium text-gray-900 dark:text-white">{data?.office_name || getOfficeNameById(branch.id) || branch.name}</td>
                             <td className="px-4 py-2 text-sm text-green-600 dark:text-green-400 font-semibold">{data?.financials?.residual_cash != null ? formatCurrency(data.financials.residual_cash) : '--'}</td>
                             <td className="px-4 py-2 text-sm text-gray-500 dark:text-gray-400">{data?.financials?.net_cash_position != null ? formatCurrency(data.financials.net_cash_position) : '--'}</td>
                             <td className="px-4 py-2 text-sm text-gray-500 dark:text-gray-400">{data?.financials?.minimum_loan_target != null ? formatCurrency(data.financials.minimum_loan_target) : '--'}</td>
                             <td className="px-4 py-2 text-sm text-gray-500 dark:text-gray-400">{data?.financials?.defaults != null ? formatCurrency(data.financials.defaults) : '--'}</td>
                             <td className="px-4 py-2 text-sm text-gray-500 dark:text-gray-400">{data?.financials?.irregular_cost_reserve != null ? formatCurrency(data.financials.irregular_cost_reserve) : '--'}</td>
                              <td className="px-4 py-2 text-sm text-center">
                                {getCashScoreBadge(data?.scores)}
                              </td>
                              <td className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400 max-w-xs truncate" title={data?.reason || ''}>
                                {data?.reason || '--'}
                              </td>
                              <td className="px-4 py-2 text-sm">
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setVerdictPopup({
                                      branchName: data?.office_name || getOfficeNameById(branch.id) || branch.name,
                                      verdict: data?.scores?.status || '--',
                                      reason: data?.reason || 'No reason provided.',
                                      financials: data?.financials,
                                      scores: data?.scores
                                    });
                                  }}
                                  className="text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 underline text-xs"
                                >
                                  Details
                                </button>
                              </td>
                           </>
                        ) : selectedKPI === 'Volume Achievement' ? (
                          <>
                            <td className="px-4 py-2 text-sm font-medium text-gray-900 dark:text-white">{branch.name}</td>
                            <td className="px-4 py-2 text-sm font-medium text-blue-600 dark:text-blue-400">{staffCount}</td>
                            <td className="px-4 py-2 text-sm font-mono font-semibold text-gray-900 dark:text-white">
                              {totalDisbursement !== null
                                ? formatCurrency(totalDisbursement)
                                : '--'}
                            </td>
                            <td className="px-4 py-2 text-sm text-gray-500 dark:text-gray-400">{kpiValue.target}</td>
                            <td className="px-4 py-2 text-sm font-semibold text-gray-900 dark:text-white">{kpiValue.current}</td>
                            <td className="px-4 py-2 text-sm"><span className={getVarianceColor(kpiValue.variance)}>{kpiValue.variance}</span></td>
                            <td className="px-4 py-2 text-sm"><span className={getTrendBadge(kpiValue.trend)}>{kpiValue.trend}</span></td>
                            <td className="px-4 py-2">
                              <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${getStatusBadge(kpiValue.status)}`}>
                                {kpiValue.status === 'good' ? 'GOOD' : kpiValue.status === 'warning' ? 'WARNING' : 'CRITICAL'}
                              </span>
                            </td>
                          </>
                        ) : (
                         <>
                           <td className="px-4 py-2 text-sm font-medium text-gray-900 dark:text-white">{branch.name}</td>
                           <td className="px-4 py-2 text-sm font-semibold text-gray-900 dark:text-white">{kpiValue.current}</td>
                            <td className="px-4 py-2 text-sm font-medium text-blue-600 dark:text-blue-400">{staffCount}</td>
                           <td className="px-4 py-2 text-sm text-gray-500 dark:text-gray-400">{kpiValue.target}</td>
                           <td className="px-4 py-2 text-sm">
                             <span className={`${getVarianceColor(kpiValue.variance)}`}>{kpiValue.variance}</span>
                           </td>
                           <td className="px-4 py-2 text-sm">
                             <span className={getTrendBadge(kpiValue.trend)}>{kpiValue.trend}</span>
                           </td>
                           <td className="px-4 py-2">
                             <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${getStatusBadge(kpiValue.status)}`}>
                               {kpiValue.status === 'good' ? 'GOOD' : kpiValue.status === 'warning' ? 'WARNING' : kpiValue.status === 'excellent' ? 'EXCELLENT' : kpiValue.status === 'moderate' ? 'MODERATE' : kpiValue.status === 'bad' ? 'BAD' : 'CRITICAL'}
                             </span>
                           </td>
                         </>
                       )}
                     </tr>
               );
            })}
          </tbody>
        </table>
      </div>

      {verdictPopup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50" onClick={() => setVerdictPopup(null)}>
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl border border-gray-200 dark:border-gray-700 p-6 max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Financial Detail: {verdictPopup.branchName}</h3>
              <button
                onClick={() => setVerdictPopup(null)}
                className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="mb-4">
              <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Verdict</p>
              <p className="text-sm text-gray-900 dark:text-white">{verdictPopup.verdict}</p>
            </div>
            <div className="mb-4">
              <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Reason</p>
              <p className="text-sm text-gray-600 dark:text-gray-400">{verdictPopup.reason}</p>
            </div>
            <div className="mb-4">
              <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Calculation Detail</p>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700 border border-gray-200 dark:border-gray-700">
                  <thead className="bg-gray-50 dark:bg-gray-900">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Item</th>
                      <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                    <tr>
                      <td className="px-3 py-2 text-sm text-gray-700 dark:text-gray-300">Minimum loan target</td>
                      <td className="px-3 py-2 text-sm text-gray-900 dark:text-white text-right">{formatCurrency(verdictPopup.financials?.minimum_loan_target)}</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 text-sm text-gray-700 dark:text-gray-300">Maximum expected repayment</td>
                      <td className="px-3 py-2 text-sm text-gray-900 dark:text-white text-right">{formatCurrency(verdictPopup.financials?.maximum_expected_repayment)}</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 text-sm text-gray-700 dark:text-gray-300">Defaults</td>
                      <td className="px-3 py-2 text-sm text-gray-900 dark:text-white text-right">{formatCurrency(verdictPopup.financials?.defaults)}</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 text-sm text-gray-700 dark:text-gray-300">Irregular cost reserve</td>
                      <td className="px-3 py-2 text-sm text-gray-900 dark:text-white text-right">{formatCurrency(verdictPopup.financials?.irregular_cost_reserve)}</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 text-sm text-gray-700 dark:text-gray-300">Mandatory fixed costs</td>
                      <td className="px-3 py-2 text-sm text-gray-900 dark:text-white text-right">{formatCurrency(verdictPopup.financials?.mandatory_fixed_cost)}</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 text-sm text-gray-700 dark:text-gray-300">Salaries</td>
                      <td className="px-3 py-2 text-sm text-gray-900 dark:text-white text-right">{formatCurrency(verdictPopup.financials?.salaries)}</td>
                    </tr>
                    <tr className="bg-gray-100 dark:bg-gray-700">
                      <td className="px-3 py-2 text-sm font-semibold text-gray-900 dark:text-white">Net cash position</td>
                      <td className="px-3 py-2 text-sm font-semibold text-gray-900 dark:text-white text-right">{formatCurrency(verdictPopup.financials?.net_cash_position)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
            {verdictPopup.scores && (
              <div className="mb-4">
                <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Score Breakdown</p>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700 border border-gray-200 dark:border-gray-700">
                    <thead className="bg-gray-50 dark:bg-gray-900">
                      <tr>
                        <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Component</th>
                        <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase">Score</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                      <tr>
                        <td className="px-3 py-2 text-sm text-gray-700 dark:text-gray-300">Disbursement</td>
                        <td className="px-3 py-2 text-sm text-gray-900 dark:text-white text-right">{verdictPopup.scores.disbursement ?? '--'}</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 text-sm text-gray-700 dark:text-gray-300">Collection</td>
                        <td className="px-3 py-2 text-sm text-gray-900 dark:text-white text-right">{verdictPopup.scores.collection ?? '--'}</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 text-sm text-gray-700 dark:text-gray-300">Residual Cash</td>
                        <td className="px-3 py-2 text-sm text-gray-900 dark:text-white text-right">{verdictPopup.scores.residual_cash ?? '--'}</td>
                      </tr>
                      <tr className="bg-gray-100 dark:bg-gray-700">
                        <td className="px-3 py-2 text-sm font-semibold text-gray-900 dark:text-white">Overall</td>
                        <td className="px-3 py-2 text-sm font-semibold text-gray-900 dark:text-white text-right">{verdictPopup.scores.overall ?? '--'}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
