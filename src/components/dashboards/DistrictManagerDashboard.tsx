'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { DashboardBase, KPICard, AlertCard, SectionCard, QuickInfoBar, JobPurpose, KPIMetricsCard, CollapsibleCard } from './DashboardBase';

import { InstitutionalHealthSummary, getInstitutionalSummaryData } from './InstitutionalHealthSummary';
import { roleCardsData } from '@/data/role-cards-data';
import { useUserKPI } from '@/hooks/useUserKPI';
import { useDistrictCashPosition } from '@/hooks/useInstitutionalCashPosition';
import { useUserPosition } from '@/hooks/useUserPosition';
import { useDistrict } from '@/hooks/useDistrict';
import { useProvince } from '@/hooks/useProvince';
import { useOffice } from '@/hooks/useOffice';
import { fetchDistrictStaffAdequacyPerformance } from '@/services/StaffAdequacyService';
import { fetchDistrictProductivityAchievement } from '@/services/ProductivityAchievementService';
import { fetchDistrictVolumeAchievement } from '@/services/VolumeAchievementService';
import { fetchDistrictVacancyImpact } from '@/services/VacancyImpactService';
import { fetchDistrictPortfolioQuality } from '@/services/PortfolioQualityService';
import { fetchDistrictCollectionEfficiency } from '@/services/CollectionEfficiencyService';
import { fetchDistrictYieldAchievements } from '@/services/YieldAchievementsService';
import { fetchDistrictProductDiversification } from '@/services/ProductDiversificationService';
import { fetchDistrictProductRiskScore } from '@/services/ProductRiskScoreService';
import { fetchDistrictMonth1DefaultPerformance } from '@/services/Month1DefaultPerformanceService';
import { fetchDistrictMonth3RecoveryAchievements } from '@/services/Month3RecoveryAchievementsService';
import { fetchDistrictRollRateControl } from '@/services/RollRateControlService';
import { fetchDistrictLongTermDelinquency } from '@/services/LongTermDelinquencyService';
import { fetchDistrictRevenueAchievements } from '@/services/RevenueAchievementsService';
import { fetchDistrictEfficiencyRatio } from '@/services/EfficiencyRatioService';
import { fetchDistrictProfitabilityContribution } from '@/services/ProfitabilityContributionService';
import { fetchDistrictGrowthTrajectory } from '@/services/GrowthTrajectoryService';
import { fetchCashHealthDistrict } from '@/services/CashPositionService';


async function fetchDistrictHeadlineMetrics(districtId: number) {
  const results = await Promise.allSettled([
    fetchDistrictStaffAdequacyPerformance(districtId),
    fetchDistrictProductivityAchievement(districtId),
    fetchDistrictVacancyImpact(districtId),
    fetchDistrictVolumeAchievement(districtId),
    fetchDistrictCollectionEfficiency(districtId),
    fetchDistrictEfficiencyRatio(districtId),
    fetchDistrictGrowthTrajectory(districtId),
    fetchDistrictLongTermDelinquency(districtId),
    fetchDistrictMonth1DefaultPerformance(districtId),
    fetchDistrictMonth3RecoveryAchievements(districtId),
    fetchDistrictPortfolioQuality(districtId),
    fetchDistrictProductDiversification(districtId),
    fetchDistrictProductRiskScore(districtId),
    fetchDistrictRollRateControl(districtId),
    fetchDistrictYieldAchievements(districtId),
    fetchDistrictRevenueAchievements(districtId),
    fetchDistrictProfitabilityContribution(districtId),
    fetchCashHealthDistrict(districtId),
  ]);
  const failedMetrics: string[] = [];

  function getResult<T>(index: number, name: string): T | undefined {
    const result = results[index] as PromiseSettledResult<T>;
    if (result.status === 'fulfilled') return result.value;
    console.error(`Failed to load district ${name} data:`, result.reason);
    failedMetrics.push(name);
    return undefined;
  }

  return {
    staffAdequacyData: getResult(0, 'staff adequacy'),
    productivityAchievementData: getResult(1, 'productivity achievement'),
    vacancyImpactData: getResult(2, 'vacancy impact'),
    volumeAchievementData: getResult(3, 'volume achievement'),
    collectionEfficiencyData: getResult(4, 'collection efficiency'),
    efficiencyRatioData: getResult(5, 'efficiency ratio'),
    growthTrajectoryData: getResult(6, 'growth trajectory'),
    longTermDelinquencyData: getResult(7, 'long-term delinquency'),
    month1DefaultPerformanceData: getResult(8, 'month-1 default performance'),
    month3RecoveryAchievementsData: getResult(9, '3-month recovery achievement'),
    portfolioQualityData: getResult(10, 'portfolio quality'),
    productDiversificationData: getResult(11, 'product diversification'),
    productRiskScoreData: getResult(12, 'product risk score'),
    rollRateControlData: getResult(13, 'roll-rate control'),
    yieldAchievementsData: getResult(14, 'yield achievement'),
    revenueAchievementsData: getResult(15, 'revenue achievement'),
    profitabilityContributionData: getResult(16, 'profitability contribution'),
    cashPositionData: getResult(17, 'cash position'),
    failedMetrics,
  };
}

interface DistrictMetricsState {
  staffAdequacyData?: any;
  productivityAchievementData?: any;
  vacancyImpactData?: any;
  loanPortfolioLoadData?: any;
  volumeAchievementData?: any;
  collectionEfficiencyData?: any;
  efficiencyRatioData?: any;
  growthTrajectoryData?: any;
  longTermDelinquencyData?: any;
  month1DefaultPerformanceData?: any;
  month3RecoveryAchievementsData?: any;
  portfolioQualityData?: any;
  productDiversificationData?: any;
  productRiskScoreData?: any;
  rollRateControlData?: any;
  yieldAchievementsData?: any;
  revenueAchievementsData?: any;
  profitabilityContributionData?: any;
  cashPositionData?: any;
  failedMetrics: string[];
}

interface DistrictManagerDashboardProps {
  position?: string;
  userTier?: string;
  districtId?: number;
}

export default function DistrictManagerDashboard({ position = 'District Manager', userTier, districtId }: DistrictManagerDashboardProps) {
  const roleCard = roleCardsData[position] || roleCardsData['District Manager'] || {
    department: 'TBD',
    reportsTo: 'TBD',
    directReports: 'TBD',
    location: 'TBD',
    jobPurpose: 'TBD',
    kpis: []
  };

  const { user, isLoading: isPositionLoading } = useUserPosition();
  const { getProvinceName } = useProvince();
  const { getOffice, loading: isOfficeLoading } = useOffice();
  const { getDistrictName } = useDistrict();

  // Get user-specific KPI data
  const { processedKPIs, isLoading: isKpiLoading, error: kpiError } = useUserKPI();

  const userProvinceId = Number((user as any)?.province_id ?? (user as any)?.provinceId ?? 0);
  const provinceName = userProvinceId ? getProvinceName(userProvinceId) : null;
  const resolvedProvinceName = provinceName && provinceName !== 'Unknown Province' ? provinceName : null;
  const officeDistrictId = user?.office_id ? Number(getOffice(user.office_id)?.districtId ?? 0) : 0;
  const userDistrictId = Number(
    (user as any)?.district_id ??
    (user as any)?.districtId ??
    (user as any)?.district?.id ??
    0
  );
  const resolvedDistrictId = districtId && districtId > 0
    ? districtId
    : userDistrictId > 0
      ? userDistrictId
      : officeDistrictId;
  const districtName = getDistrictName(resolvedDistrictId);
  const resolvedDistrictName = resolvedDistrictId > 0 && districtName ? districtName : null;
  const [districtMetrics, setDistrictMetrics] = useState<DistrictMetricsState | null>(null);
  const [isDistrictMetricsLoading, setIsDistrictMetricsLoading] = useState(true);
  const [districtMetricsError, setDistrictMetricsError] = useState<string | null>(null);

  useEffect(() => {
    if (isPositionLoading || isOfficeLoading) return;

    if (!resolvedDistrictId) {
      setDistrictMetrics(null);
      setDistrictMetricsError('No district is assigned to this account.');
      setIsDistrictMetricsLoading(false);
      return;
    }

    let active = true;
    setIsDistrictMetricsLoading(true);
    setDistrictMetricsError(null);

    fetchDistrictHeadlineMetrics(resolvedDistrictId)
      .then((data) => {
        if (!active) return;
        setDistrictMetrics(data);
        setDistrictMetricsError(data.failedMetrics.length
          ? `Some district KPI data could not be loaded: ${data.failedMetrics.join(', ')}.`
          : null);
      })
      .catch((error: unknown) => {
        if (!active) return;
        const message = error instanceof Error ? error.message : 'Failed to load district KPI data.';
        setDistrictMetricsError(message);
      })
      .finally(() => {
        if (active) setIsDistrictMetricsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isPositionLoading, isOfficeLoading, resolvedDistrictId]);
  
  // Build KPIs from user-specific KPI data
  const kpis = processedKPIs.length > 0 ? processedKPIs.map(kpi => ({
    name: kpi.name,
    baseline: kpi.baseline.toString(),
    target: kpi.target.toString(),
    weight: `${kpi.weight}%`
  })) : [];

  

  // Drill-down for District Manager: branches -> consultants -> transactions
  const [drillView, setDrillView] = useState<'branches' | 'consultants' | 'transactions'>('branches');
  const [selectedBranch, setSelectedBranch] = useState<number | null>(null);
  const [selectedConsultant, setSelectedConsultant] = useState<number | null>(null);

  // Mock data
  const mockBranches = Array.from({length: 6}, (_, i) => ({
    id: i + 1,
    name: `Branch ${i + 1}`,
    avgDefaultRate: (25 + Math.random() * 10).toFixed(2),
  }));

  const mockConsultants = (branchId: number) => Array.from({length: 8}, (_, i) => ({
    id: i + 1,
    name: `Consultant ${i + 1} in Branch ${branchId}`,
    performance: (70 + Math.random() * 30).toFixed(2),
  }));

  const mockTransactions = (consultantId: number) => Array.from({length: 15}, (_, i) => ({
    id: i + 1,
    amount: (1000 + Math.random() * 9000).toFixed(2),
    status: ['Active', 'Defaulted', 'Recovered'][Math.floor(Math.random() * 3)],
  }));

  // Render functions
  const renderBranches = () => (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {mockBranches.map(branch => (
        <div
          key={branch.id}
          className="p-4 bg-white dark:bg-gray-800 rounded-lg shadow cursor-pointer hover:shadow-md"
          onClick={() => {
            setSelectedBranch(branch.id);
            setDrillView('consultants');
          }}
        >
          <h3 className="font-bold">{branch.name}</h3>
          <p>Default Rate: {branch.avgDefaultRate}%</p>
        </div>
      ))}
    </div>
  );

  const renderConsultants = () => {
    if (!selectedBranch) return null;
    const consultants = mockConsultants(selectedBranch);
    return (
      <div>
        <button onClick={() => setDrillView('branches')} className="mb-4 text-blue-500">Back to Branches</button>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {consultants.map(consultant => (
            <div
              key={consultant.id}
              className="p-4 bg-white dark:bg-gray-800 rounded-lg shadow cursor-pointer hover:shadow-md"
              onClick={() => {
                setSelectedConsultant(consultant.id);
                setDrillView('transactions');
              }}
            >
              <h3 className="font-bold">{consultant.name}</h3>
              <p>Performance: {consultant.performance}%</p>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderTransactions = () => {
    if (!selectedConsultant) return null;
    const transactions = mockTransactions(selectedConsultant);
    return (
      <div>
        <button onClick={() => setDrillView('consultants')} className="mb-4 text-blue-500">Back to Consultants</button>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead>
              <tr>
                <th>ID</th>
                <th>Amount</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map(transaction => (
                <tr key={transaction.id}>
                  <td>{transaction.id}</td>
                  <td>K{transaction.amount}</td>
                  <td>{transaction.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  // Custom summary data with dynamic aggregated District Structure & Staffing
  const summaryData = useMemo(() => {
    const baseData = getInstitutionalSummaryData(
      'district', 
      'District View', 
      districtMetrics?.staffAdequacyData, 
      districtMetrics?.productivityAchievementData, 
      districtMetrics?.vacancyImpactData, 
      districtMetrics?.loanPortfolioLoadData,
      districtMetrics?.volumeAchievementData,
      districtMetrics?.collectionEfficiencyData,
      districtMetrics?.efficiencyRatioData,
      districtMetrics?.growthTrajectoryData,
      districtMetrics?.longTermDelinquencyData,
      districtMetrics?.month1DefaultPerformanceData,
      districtMetrics?.month3RecoveryAchievementsData,
      districtMetrics?.portfolioQualityData,
      districtMetrics?.productDiversificationData,
      districtMetrics?.productRiskScoreData,
      districtMetrics?.rollRateControlData,
      districtMetrics?.yieldAchievementsData,
      districtMetrics?.revenueAchievementsData,
      districtMetrics?.profitabilityContributionData,
      districtMetrics?.cashPositionData,
      undefined
    );
    let updatedData = { ...baseData };

    // Update key metrics with individual KPI data
    let keyMetrics = [...updatedData.keyMetrics];
    
    // Update Staff Adequacy Score key metric
    if (districtMetrics?.staffAdequacyData) {
      keyMetrics = keyMetrics.map(metric => {
        if (metric.parameter === 'Staff Adequacy Score') {
          return {
            ...metric,
            institutionalAvg: districtMetrics?.staffAdequacyData?.instAvg || '--',
            currentPeriod: `${districtMetrics?.staffAdequacyData?.normalized_score || 0}%`,
            target: '100%',
            variance: `${(districtMetrics?.staffAdequacyData?.normalized_score || 0) - (districtMetrics?.staffAdequacyData?.target || 100)}%`,
            trend: ((districtMetrics?.staffAdequacyData?.normalized_score || 0) >= (districtMetrics?.staffAdequacyData?.target || 100) ? '↑' : '↓') as '↑' | '↓' | '→',
            provAvg: '90%',
            contribution: `${districtMetrics?.staffAdequacyData?.percentage_point || 0}/25pp ${(districtMetrics?.staffAdequacyData?.normalized_score || 0) >= (districtMetrics?.staffAdequacyData?.target || 100) ? '▲' : '▼'}`
          };
        }
        return metric;
      });
    }

    // Update Productivity Achievement key metric
    if (districtMetrics?.productivityAchievementData) {
      const normalizedScore = parseFloat(districtMetrics?.productivityAchievementData?.normalized_score || '0');
      const percentagePoint = parseFloat(districtMetrics?.productivityAchievementData?.percentage_point || '0');
      const weight = parseFloat((districtMetrics?.productivityAchievementData?.weight || '0%').replace('%', ''));
      
      keyMetrics = keyMetrics.map(metric => {
        if (metric.parameter === 'Productivity Achievement') {
          return {
            ...metric,
            institutionalAvg: '--',
            currentPeriod: `${normalizedScore}%`,
            target: '≥100%',
            variance: `${normalizedScore - districtMetrics?.productivityAchievementData?.target}%`,
            trend: (normalizedScore >= districtMetrics?.productivityAchievementData?.target ? '↑' : '↓') as '↑' | '↓' | '→',
            provAvg: '93%',
            contribution: `${percentagePoint}/${weight}pp ${normalizedScore >= districtMetrics?.productivityAchievementData?.target ? '▲' : '▼'}`
          };
        }
        return metric;
      });
    }

    // Update Vacancy Impact key metric
    if (districtMetrics?.vacancyImpactData) {
      const normalizedScore = (districtMetrics?.vacancyImpactData?.normalized_score || 0) * 100;
      const percentagePoint = districtMetrics?.vacancyImpactData?.percentage_point || 0;
      const weight = parseFloat((districtMetrics?.vacancyImpactData?.weight || '0%').replace('%', ''));
      const variance = normalizedScore - (districtMetrics?.vacancyImpactData?.target || 0);
      
      keyMetrics = keyMetrics.map(metric => {
        if (metric.parameter === 'Vacancy Impact') {
          return {
            ...metric,
            institutionalAvg: '--',
            currentPeriod: `${normalizedScore.toFixed(1)}%`,
            target: '≥0%',
            variance: `${variance.toFixed(1)}%`,
            trend: (normalizedScore >= districtMetrics?.vacancyImpactData?.target ? '↑' : '↓') as '↑' | '↓' | '→',
            provAvg: '92%',
            contribution: `${percentagePoint.toFixed(1)}/${weight}pp ${normalizedScore >= districtMetrics?.vacancyImpactData?.target ? '▲' : '▼'}`
          };
        }
        return metric;
      });
    }

    // Update Volume Achievement key metric
    if (districtMetrics?.volumeAchievementData) {
      const normalizedScore = parseFloat(districtMetrics?.volumeAchievementData?.normalized_score || '0');
      const percentagePoint = parseFloat(districtMetrics?.volumeAchievementData?.percentage_point || '0');
      const weight = parseFloat((districtMetrics?.volumeAchievementData?.weight || '0%').replace('%', ''));
      const branchTarget = parseFloat(districtMetrics?.volumeAchievementData?.branch_target || '0');
      const totalDisbursement = parseFloat(districtMetrics?.volumeAchievementData?.total_disbursement || '0');
      
      keyMetrics = keyMetrics.map(metric => {
        if (metric.parameter === 'Volume Achievement') {
          return {
            ...metric,
            institutionalAvg: '--',
            currentPeriod: `${normalizedScore.toFixed(1)}%`,
            target: `≥${branchTarget.toLocaleString()}`,
            variance: `${totalDisbursement >= branchTarget ? '+' : ''}${(totalDisbursement - branchTarget).toLocaleString()}`,
            trend: (totalDisbursement >= branchTarget ? '↑' : '↓') as '↑' | '↓' | '→',
            provAvg: '88%',
            contribution: `${percentagePoint.toFixed(1)}/${weight}pp ${totalDisbursement >= branchTarget ? '▲' : '▼'}`
          };
        }
        return metric;
      });
    }

    // Update Portfolio Load Balance key metric
    if (districtMetrics?.loanPortfolioLoadData) {
      const normalizedScore = parseFloat(districtMetrics?.loanPortfolioLoadData?.score || '0');
      const percentagePoint = districtMetrics?.loanPortfolioLoadData?.percentage_point || 0;
      const weight = parseFloat((districtMetrics?.loanPortfolioLoadData?.weight || '0%').replace('%', ''));
      const variance = normalizedScore - (districtMetrics?.loanPortfolioLoadData?.target || 0);
      
      keyMetrics = keyMetrics.map(metric => {
        if (metric.parameter === 'Portfolio Load Balance') {
          return {
            ...metric,
            institutionalAvg: '--',
            currentPeriod: `${normalizedScore.toFixed(1)}%`,
            target: '100%',
            variance: `${variance.toFixed(1)}%`,
            trend: (normalizedScore >= districtMetrics?.loanPortfolioLoadData?.target ? '↑' : '↓') as '↑' | '↓' | '→',
            provAvg: '94%',
            contribution: `${percentagePoint.toFixed(1)}/${weight}pp ${normalizedScore >= districtMetrics?.loanPortfolioLoadData?.target ? '▲' : '▼'}`
          };
        }
        return metric;
      });
    }

    // Update Loan Consultant Performance with Volume Achievement data
    if (districtMetrics?.volumeAchievementData) {
      const normalizedScore = parseFloat(districtMetrics?.volumeAchievementData?.normalized_score || '0');
      const variance = normalizedScore - 100;
      
      updatedData = {
        ...updatedData,
        parameters: updatedData.parameters.map(param => {
          if (param.name === 'Loan Consultant Performance') {
            const trend = normalizedScore >= 90 ? '↑' : normalizedScore >= 70 ? '→' : '↓';
            const status = normalizedScore >= 90 ? 'good' : normalizedScore >= 70 ? 'warning' : 'critical';
            
            return {
              ...param,
              institutionalAvg: districtMetrics?.volumeAchievementData?.instAvg || '90%',
              variance: `${variance.toFixed(1)}%`,
              varianceAbs: `${Math.abs(variance).toFixed(1)}pp`,
              trend: trend as '↑' | '↓' | '→',
              status: status as 'good' | 'warning' | 'critical'
            };
          }
          return param;
        })
      };
    }

      // Update Cash Position Score key metric using Cash Health District API payload
      if (districtMetrics?.cashPositionData) {
        const financials = districtMetrics?.cashPositionData?.financials || {};
        const scores = districtMetrics?.cashPositionData?.scores || {};
        const overallScore = scores.overall ?? null;
        const residualCash = financials.residual_cash;
        const netCashPosition = financials.net_cash_position;
        const minimumLoanTarget = financials.minimum_loan_target;
        const defaults = financials.defaults;
        const irregularCosts = financials.irregular_cost_reserve;
        const reason = districtMetrics?.cashPositionData?.reason || '';

        const currentPeriod = overallScore != null
          ? `${overallScore.toFixed(1)}%`
          : residualCash != null ? `K${residualCash.toLocaleString()}`
          : netCashPosition != null ? `K${netCashPosition.toLocaleString()}`
          : '--';
        const target = residualCash != null ? '≥K0' : 'K100,000';
        const variance = overallScore != null
          ? `${(overallScore - 100).toFixed(1)}%`
          : residualCash != null
            ? `${residualCash >= 0 ? '+' : '-'}${Math.abs(residualCash).toLocaleString()}`
            : netCashPosition != null
              ? `${netCashPosition >= 0 ? '+' : '-'}${Math.abs(netCashPosition).toLocaleString()}`
              : '--';
        const trend = overallScore != null
          ? (overallScore >= 90 ? '↑' : overallScore >= 70 ? '→' : '↓')
          : residualCash != null
            ? (residualCash >= 0 ? '↑' : '↓')
            : netCashPosition != null
              ? (netCashPosition >= 0 ? '↑' : '↓')
              : '→';
        const status = overallScore != null
          ? (overallScore >= 90 ? 'good' : overallScore >= 70 ? 'warning' : 'critical')
          : residualCash != null
            ? (residualCash >= 0 ? 'good' : 'critical')
            : netCashPosition != null
              ? (netCashPosition >= 0 ? 'good' : 'critical')
              : 'warning';

        keyMetrics = keyMetrics.map(metric => {
          if (metric.parameter === 'Cash Position Score') {
            return {
              ...metric,
              institutionalAvg: '--',
              currentPeriod,
              target,
              variance,
              trend: trend as '↑' | '↓' | '→',
              provAvg: '90%',
              contribution: overallScore != null ? `${overallScore.toFixed(1)} of 100pp` : reason || '--'
            };
          }
          return metric;
        });
      }

      // Update Efficiency Ratio (CIR) key metric
      if (districtMetrics?.efficiencyRatioData) {
        const cirValue = parseFloat(districtMetrics?.efficiencyRatioData?.CIR || '0') * 100;
        const target = parseFloat(districtMetrics?.efficiencyRatioData?.target || '55');
        const weight = parseFloat((districtMetrics?.efficiencyRatioData?.weight || '0%').replace('%', ''));
        const percentagePoint = parseFloat(districtMetrics?.efficiencyRatioData?.percentage_point || '0');
        
        keyMetrics = keyMetrics.map(metric => {
          if (metric.parameter === 'Efficiency Ratio (CIR)') {
            return {
              ...metric,
              institutionalAvg: '--',
              currentPeriod: `${cirValue.toFixed(2)}%`,
              target: `≤${target}%`,
              variance: `${(cirValue - target).toFixed(2)}%`,
              trend: (cirValue <= target ? '↑' : '↓') as '↑' | '↓' | '→',
              provAvg: '90%',
              contribution: `${percentagePoint.toFixed(2)}/${weight}pp ${cirValue <= target ? '▲' : '▼'}`
            };
          }
          return metric;
        });
        
        updatedData = {
          ...updatedData,
          parameters: updatedData.parameters.map(param => {
            if (param.name === 'Efficiency Ratio (CIR)') {
              return {
                ...param,
                institutionalAvg: '--',
                userLevelAvg: `${cirValue.toFixed(2)}%`,
                target: `≤${target}%`,
                variance: `${(cirValue - target).toFixed(2)}%`,
                trend: (cirValue <= target ? '↑' : '↓') as '↑' | '↓' | '→',
                status: (cirValue <= target ? 'good' : 'warning') as 'good' | 'warning' | 'critical'
              };
            }
            return param;
          })
        };
      }

      // Update Growth Trajectory key metric
      if (districtMetrics?.growthTrajectoryData) {
        const momRevenue = parseFloat(String(districtMetrics?.growthTrajectoryData?.mom_revenue || '0')) * 100;
        const target = 2.5;
        
        keyMetrics = keyMetrics.map(metric => {
          if (metric.parameter === 'Growth trajectory alignment') {
            return {
              ...metric,
              institutionalAvg: '--',
              currentPeriod: `${momRevenue.toFixed(2)}%`,
              target: '≥2.5%',
              variance: `${(momRevenue - target).toFixed(2)}%`,
              trend: (momRevenue >= target ? '↑' : '↓') as '↑' | '↓' | '→',
              provAvg: '90%',
              contribution: `${(momRevenue >= target ? 100 : 0).toFixed(0)} of 10pp ${momRevenue >= target ? '▲' : '▼'}`
            };
          }
          return metric;
        });
        
        updatedData = {
          ...updatedData,
          parameters: updatedData.parameters.map(param => {
            if (param.name === 'Growth trajectory alignment') {
              return {
                ...param,
                institutionalAvg: '--',
                userLevelAvg: `${momRevenue.toFixed(2)}%`,
                target: '≥2.5%',
                variance: `${(momRevenue - target).toFixed(2)}%`,
                trend: (momRevenue >= target ? '↑' : '↓') as '↑' | '↓' | '→',
                status: (momRevenue >= target ? 'good' : 'warning') as 'good' | 'warning' | 'critical'
              };
            }
            return param;
          })
        };
      }

      // Update Revenue Achievement key metric
      if (districtMetrics?.revenueAchievementsData) {
        const score = parseFloat(districtMetrics?.revenueAchievementsData?.average_score || '0');
        const target = parseFloat(districtMetrics?.revenueAchievementsData?.target || '100');
        const weight = parseFloat(String(districtMetrics?.revenueAchievementsData?.weight || '0%').replace('%', ''));
        const percentagePoint = parseFloat(String(districtMetrics?.revenueAchievementsData?.percentage_point || '0'));
        
        keyMetrics = keyMetrics.map(metric => {
          if (metric.parameter === 'Revenue achievement') {
            return {
              ...metric,
              institutionalAvg: '--',
              currentPeriod: `${score.toFixed(2)}%`,
              target: `≥${target}%`,
              variance: `${(score - target).toFixed(2)}%`,
              trend: (score >= target ? '↑' : '↓') as '↑' | '↓' | '→',
              provAvg: '90%',
              contribution: `${percentagePoint.toFixed(2)}/${weight}pp ${score >= target ? '▲' : '▼'}`
            };
          }
          return metric;
        });
        
        updatedData = {
          ...updatedData,
          parameters: updatedData.parameters.map(param => {
            if (param.name === 'Revenue achievement') {
              return {
                ...param,
                institutionalAvg: '--',
                userLevelAvg: `${score.toFixed(2)}%`,
                target: `≥${target}%`,
                variance: `${(score - target).toFixed(2)}%`,
                trend: (score >= target ? '↑' : '↓') as '↑' | '↓' | '→',
                status: (score >= target ? 'good' : score >= 70 ? 'warning' : 'critical') as 'good' | 'warning' | 'critical'
              };
            }
            return param;
          })
        };
      }

      // Update Profitability Contribution key metric
      if (districtMetrics?.profitabilityContributionData) {
        const scoreStr = districtMetrics?.profitabilityContributionData?.score || districtMetrics?.profitabilityContributionData?.average_score || '0';
        const score = parseFloat(scoreStr.replace('%', ''));
        const target = parseFloat(districtMetrics?.profitabilityContributionData?.target || '100');
        const weightStr = districtMetrics?.profitabilityContributionData?.weight || '0%';
        const weight = parseFloat(String(weightStr).replace('%', ''));
        const percentagePoint = parseFloat(String(districtMetrics?.profitabilityContributionData?.percentage_point || '0'));
        
        keyMetrics = keyMetrics.map(metric => {
          if (metric.parameter === 'Profitability contribution') {
            return {
              ...metric,
              institutionalAvg: '--',
              currentPeriod: `${score.toFixed(2)}%`,
              target: '≥ institutional avg',
              variance: `${(score - target).toFixed(2)}%`,
              trend: (score >= target ? '↑' : '↓') as '↑' | '↓' | '→',
              provAvg: '90%',
              contribution: `${percentagePoint.toFixed(2)}/${weight}pp ${score >= target ? '▲' : '▼'}`
            };
          }
          return metric;
        });
        
        updatedData = {
          ...updatedData,
          parameters: updatedData.parameters.map(param => {
            if (param.name === 'Profitability contribution') {
              return {
                ...param,
                institutionalAvg: '--',
                userLevelAvg: `${score.toFixed(2)}%`,
                target: '≥ institutional avg',
                variance: `${(score - target).toFixed(2)}%`,
                trend: (score >= target ? '↑' : '↓') as '↑' | '↓' | '→',
                status: (score >= 90 ? 'good' : score >= 70 ? 'warning' : 'critical') as 'good' | 'warning' | 'critical'
              };
            }
            return param;
          })
        };
      }

      // Recalculate overall score based on updated parameters
      const overallScore = Math.round(
        updatedData.parameters.reduce((sum, param) => {
          const score = parseFloat(param.userLevelAvg.replace('%', ''));
          return sum + (isNaN(score) ? 0 : score);
        }, 0) / updatedData.parameters.length
      );

      // Mocked previous 3 months scores (fixed snapshots)
      const prevMonth1 = 68;
      const prevMonth2 = 62;
      const prevMonth3 = 65;
      const previousScore = Math.round((prevMonth1 + prevMonth2 + prevMonth3) / 3);
      const prevMonthScores = [
        { label: '3 months ago', score: prevMonth3 },
        { label: '2 months ago', score: prevMonth2 },
        { label: 'last month', score: prevMonth1 }
      ];

      // Use overall institutional average from base data which is computed from headline parameter averages
      const overallInstAvg = baseData.overallInstAvg;

      return {
        ...updatedData,
        keyMetrics,
        overallScore,
        previousScore,
        prevMonthScores,
        overallInstAvg
      };
    }, [districtMetrics]);

  return (
    <DashboardBase
      title={roleCard.title}
      subtitle="Cross-branch performance and district-wide oversight"
      userTier={userTier}
      districtName={resolvedDistrictName}
    >
      {/* Institutional Health Summary - Landing Page View */}
      <InstitutionalHealthSummary
        userLevel="district"
        userLevelLabel="District View"
        userDistrictId={resolvedDistrictId}
        parameters={summaryData.parameters}
        keyMetrics={summaryData.keyMetrics}
        recentActivities={summaryData.recentActivities}
        overallScore={summaryData.overallScore}
        previousScore={summaryData.previousScore}
        prevMonthScores={summaryData.prevMonthScores}
        overallInstAvg={summaryData.overallInstAvg}
        overallTarget={summaryData.overallTarget}
        staffAdequacyData={districtMetrics?.staffAdequacyData}
        productivityAchievementData={districtMetrics?.productivityAchievementData}
        vacancyImpactData={districtMetrics?.vacancyImpactData}
        volumeAchievementData={districtMetrics?.volumeAchievementData}
        loanPortfolioLoadData={districtMetrics?.loanPortfolioLoadData}
        collectionEfficiencyData={districtMetrics?.collectionEfficiencyData}
        efficiencyRatioData={districtMetrics?.efficiencyRatioData}
        growthTrajectoryData={districtMetrics?.growthTrajectoryData}
        longTermDelinquencyData={districtMetrics?.longTermDelinquencyData}
        month1DefaultPerformanceData={districtMetrics?.month1DefaultPerformanceData}
        month3RecoveryAchievementsData={districtMetrics?.month3RecoveryAchievementsData}
        portfolioQualityData={districtMetrics?.portfolioQualityData}
        productDiversificationData={districtMetrics?.productDiversificationData}
        productRiskScoreData={districtMetrics?.productRiskScoreData}
        rollRateControlData={districtMetrics?.rollRateControlData}
        yieldAchievementsData={districtMetrics?.yieldAchievementsData}
        revenueAchievementsData={districtMetrics?.revenueAchievementsData}
        profitabilityContributionData={districtMetrics?.profitabilityContributionData}
        cashPositionData={districtMetrics?.cashPositionData}
        isLoading={isDistrictMetricsLoading || isKpiLoading}
      />
      {(districtMetricsError || kpiError) && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {[districtMetricsError, kpiError].filter(Boolean).join(' ')}
        </p>
      )}
      
    </DashboardBase>
  );
}
