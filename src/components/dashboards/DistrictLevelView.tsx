'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useDistrict } from '@/hooks/useDistrict';
import { useProvince } from '@/hooks/useProvince';
import { useOffice } from '@/hooks/useOffice';
import { calculateCashPositionScore, kpiConfigs, calculateProvinceInstitutionAvg } from './ProvinceInstitutionAvg';
import { KpiSummaryHeader } from './KpiSummaryHeader';
import { calculateStaffAdequacyScore, getActualLCs } from '@/lib/staffing';
import { fetchOfficeUsers } from '@/services/OfficeUserService';
import { fetchDistrictStaffAdequacyPerformance } from '@/services/StaffAdequacyService';
import { fetchDistrictProductivityAchievement } from '@/services/ProductivityAchievementService';
import { fetchVolumeAchievementForOffices } from '@/services/VolumeAchievementService';
import { fetchDistrictVacancyImpact } from '@/services/VacancyImpactService';
import { fetchDistrictPortfolioQuality } from '@/services/PortfolioQualityService';
import { fetchDistrictVettingCompliance } from '@/services/VettingComplianceService';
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
import { fetchLoanPortfolioLoadForOffices } from '@/services/LoanPortfolioLoadService';
import { fetchHeadlineKpiForOffices, isHeadlineKpi, normalizeHeadlineKpi } from '@/services/HeadlineKpiRollupService';

interface DistrictLevelViewProps {
  selectedKPI: string;
  selectedProvince: number;
  onDistrictClick: (districtId: number) => void;
  onBack: () => void;
}

export function DistrictLevelView({ selectedKPI, selectedProvince, onDistrictClick, onBack }: DistrictLevelViewProps) {
  const { getDistrictsByProvince, loading: districtsLoading, error: districtsError } = useDistrict();
  const { getProvinceName } = useProvince();
  const { offices, loading: officesLoading } = useOffice();
  
  const provinceName = getProvinceName(selectedProvince);
  const districts = useMemo(
    () => getDistrictsByProvince(selectedProvince).filter(district => Number(district.offices_count) > 0),
    [selectedProvince, getDistrictsByProvince]
  );

  const [districtData, setDistrictData] = useState<Record<string, any>>({});
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [showKpiInfo, setShowKpiInfo] = useState<boolean>(false);

  // Sort districts by district average score (highest to lowest)
  const sortedDistricts = useMemo(() => {
    return [...districts].sort((a, b) => {
      const dataA = districtData[a.id];
      const dataB = districtData[b.id];

      if (!dataA || !dataB) return 0;

      let scoreA = 0;
      let scoreB = 0;

      switch(normalizeHeadlineKpi(selectedKPI)) {
        case 'Staff Adequacy Score':
        case 'Productivity Achievement':
        case 'Productivity Achievement Score':
        case 'Vacancy Impact':
        case 'Volume Achievement':
          scoreA = parseFloat(dataA.average_normalized_score || '0');
          scoreB = parseFloat(dataB.average_normalized_score || '0');
          break;
        case 'Portfolio quality':
        case 'Product distribution mix':
        case 'Revenue yield per product':
        case 'Product risk contribution':
        case 'Margin alignment with strategy':
        case 'Default rate (branch, province, institutional)':
        case 'Default aging analysis':
        case 'Recovery rate within 3 months':
        case 'Risk migration trends':
        case 'Revenue achievement':
        case 'Growth trajectory alignment':
        case 'Profitability contribution':
          scoreA = parseFloat(dataA.average_score || '0');
          scoreB = parseFloat(dataB.average_score || '0');
          break;
        case 'Portfolio Load Balance':
        case 'Below-Threshold Risk':
          scoreA = parseFloat(dataA.average_score || '0');
          scoreB = parseFloat(dataB.average_score || '0');
          break;
        default:
          scoreA = parseFloat(dataA.average_score || '0');
          scoreB = parseFloat(dataB.average_score || '0');
          break;
      }

      // Sort descending (highest first), except Below-Threshold Risk where lowest (worst liquidity) should be first
      if (selectedKPI === 'Below-Threshold Risk') {
        return scoreA - scoreB;
      }
      return scoreB - scoreA;
    });
  }, [districts, districtData, selectedKPI]);

  // Calculate Province Average by averaging district scores
  const calculateProvinceAvg = useMemo(() => {
    if (!selectedKPI || districts.length === 0) return '--';
    
    let total = 0;
    let count = 0;
    
    districts.forEach(district => {
      const data = districtData[district.id];
      if (!data) return;
      
      let rawScore: number | string | null | undefined;
      switch(normalizeHeadlineKpi(selectedKPI)) {
        case 'Staff Adequacy Score':
        case 'Productivity Achievement':
        case 'Productivity Achievement Score':
        case 'Vacancy Impact':
        case 'Volume Achievement':
          rawScore = data.average_normalized_score;
          break;
        case 'Portfolio quality':
        case 'Product distribution mix':
        case 'Revenue yield per product':
        case 'Product risk contribution':
        case 'Margin alignment with strategy':
        case 'Default rate (branch, province, institutional)':
        case 'Default aging analysis':
        case 'Recovery rate within 3 months':
        case 'Risk migration trends':
        case 'Revenue achievement':
        case 'Growth trajectory alignment':
        case 'Profitability contribution':
          rawScore = data.average_score;
          break;
        case 'Portfolio Load Balance':
        case 'Below-Threshold Risk':
          rawScore = data.average_score;
          break;
        default:
          rawScore = data.average_score;
          break;
      }
      const score = rawScore == null ? NaN : Number.parseFloat(String(rawScore));

      if (Number.isFinite(score)) {
        const officeCount = Number(data.scored_offices_count ?? data.offices_count ?? 1);
        if (officeCount > 0) {
          total += score * officeCount;
          count += officeCount;
        }
      }
    });
    
    if (count === 0) return '--';
    
    const average = total / count;
    
    // Format based on KPI type
    if (selectedKPI === 'Vacancy Impact') {
      return `${average.toFixed(2)}%`;
    } else if (selectedKPI === 'Portfolio Load Balance') {
      return `${average.toFixed(2)}%`;
    } else if (normalizeHeadlineKpi(selectedKPI) === 'Product distribution mix') {
      return `${average.toFixed(3)}`;
    } else if (normalizeHeadlineKpi(selectedKPI) === 'Product risk contribution') {
      return `${average.toFixed(2)}`;
    } else if (selectedKPI === 'Branch revenue') {
      return `K${average.toLocaleString()}`;
    } else {
      return `${average.toFixed(2)}%`;
    }
  }, [selectedKPI, districts, districtData]);

  useEffect(() => {
    // Skip if no districts or no KPI selected
    if (!selectedKPI || districts.length === 0) return;
    if (
      (selectedKPI === 'Staff Adequacy Score' || selectedKPI === 'Portfolio Load Balance' || selectedKPI === 'Volume Achievement' || isHeadlineKpi(selectedKPI))
      && officesLoading
    ) return;
    
    const fetchKPI = async () => {
      setDataLoading(true);
      setDataError(null);
      const newData: Record<string, any> = {};

      try {
        for (const district of districts) {
          try {
            let data: any = null;
            const districtOffices = offices.filter(office => String(office.districtId) === String(district.id));
            const headlineMetricData = await fetchHeadlineKpiForOffices(
              districtOffices.map(office => office.id),
              selectedKPI
            );

            if (headlineMetricData) {
              data = headlineMetricData;
            } else switch(selectedKPI) {
               case 'Staff Adequacy Score': {
                 const districtStaffData = await fetchDistrictStaffAdequacyPerformance(district.id);
                 const districtOffices = offices.filter(office => String(office.districtId) === String(district.id));
                 const officeScores = await Promise.all(districtOffices.map(async office => {
                   const officeUsers = await fetchOfficeUsers(office.id);
                   return calculateStaffAdequacyScore(officeUsers.users.length, office.branchCapacity);
                 }));
                 const validOfficeScores = officeScores.filter((score): score is number => score !== null);
                 data = {
                   ...districtStaffData,
                   average_normalized_score: validOfficeScores.length > 0
                     ? validOfficeScores.reduce((total, score) => total + score, 0) / validOfficeScores.length
                     : null
                 };
                 break;
               }
               case 'Productivity Achievement':
               case 'Productivity Achievement Score':
                 data = await fetchDistrictProductivityAchievement(district.id);
                 break;
              case 'Volume Achievement': {
                const districtOffices = offices.filter(office => String(office.districtId) === String(district.id));
                const [volumeAchievementData, staffAdequacyData] = await Promise.all([
                  fetchVolumeAchievementForOffices(districtOffices.map(office => office.id)),
                  fetchDistrictStaffAdequacyPerformance(district.id)
                ]);
                data = {
                  ...volumeAchievementData,
                  total_staff: staffAdequacyData.total_staff
                };
                break;
              }
              case 'Vacancy Impact': {
                const [vacancyImpactData, staffAdequacyData] = await Promise.all([
                  fetchDistrictVacancyImpact(district.id),
                  fetchDistrictStaffAdequacyPerformance(district.id)
                ]);
                data = {
                  ...vacancyImpactData,
                  total_staff: staffAdequacyData.total_staff
                };
                break;
              }
              case 'Portfolio Quality Score':
                data = await fetchDistrictPortfolioQuality(district.id);
                break;
              case 'Vetting compliance':
                data = await fetchDistrictVettingCompliance(district.id);
                break;
              case 'Collection Efficiency':
                data = await fetchDistrictCollectionEfficiency(district.id);
                break;
              case 'Yield Achievement':
                data = await fetchDistrictYieldAchievements(district.id);
                break;
              case 'Product diversification':
                data = await fetchDistrictProductDiversification(district.id);
                break;
              case 'Product Risk Score':
                data = await fetchDistrictProductRiskScore(district.id);
                break;
              case 'Month-1 Default Performance':
                data = await fetchDistrictMonth1DefaultPerformance(district.id);
                break;
              case '3-Month Recovery Achievement':
                data = await fetchDistrictMonth3RecoveryAchievements(district.id);
                break;
              case 'Roll-Rate Control':
                data = await fetchDistrictRollRateControl(district.id);
                break;
              case 'Long-Term Delinquency Risk':
                data = await fetchDistrictLongTermDelinquency(district.id);
                break;
              case 'Revenue Achievement':
                data = await fetchDistrictRevenueAchievements(district.id);
                break;
              case 'Efficiency Ratio (CIR)':
                data = await fetchDistrictEfficiencyRatio(district.id);
                break;
              case 'Profitability Contribution':
                data = await fetchDistrictProfitabilityContribution(district.id);
                break;
              case 'Growth Trajectory':
                data = await fetchDistrictGrowthTrajectory(district.id);
                break;
              case 'Cash Position Score':
                data = await fetchCashHealthDistrict(district.id);
                break;
              case 'Portfolio Load Balance': {
                const districtOffices = offices.filter(office => String(office.districtId) === String(district.id));
                const [portfolioLoadData, staffAdequacyData] = await Promise.all([
                  fetchLoanPortfolioLoadForOffices(districtOffices.map(office => office.id)),
                  fetchDistrictStaffAdequacyPerformance(district.id)
                ]);
                data = {
                  ...portfolioLoadData,
                  total_staff: staffAdequacyData.total_staff
                };
                break;
              }
            }
            newData[district.id] = data;
          } catch (err) {
            console.error(`Failed to fetch KPI for district ${district.id}:`, err);
            newData[district.id] = null;
          }
        }
        setDistrictData(newData);
      } catch (err) {
        setDataError(err instanceof Error ? err.message : 'Failed to fetch district data');
      } finally {
        setDataLoading(false);
      }
    };

    fetchKPI();
  }, [selectedKPI, districts, offices, officesLoading]);

  const getTrendBadge = (trend: '↑' | '↓' | '→') => {
    if (trend === '↑') return 'text-green-600 dark:text-gray-600 text-lg font-bold';
    if (trend === '↓') return 'text-red-600 dark:text-gray-600 text-lg font-bold';
    return 'text-orange-500 dark:text-gray-600 text-lg font-bold';
  };

  const getStatusBadge = (status: 'good' | 'warning' | 'critical') => {
    switch (status) {
      case 'good': return 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300';
      case 'warning': return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300';
      case 'critical': return 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300';
    }
  };

  const getVarianceColor = (variance: string) => {
    if (variance.startsWith('+')) return 'text-red-600 dark:text-red-400 font-semibold';
    if (variance.startsWith('-')) return 'text-green-600 dark:text-green-400 font-semibold';
    return 'text-gray-600 dark:text-gray-400';
  };

  const tableHeaders = useMemo(() => {
    switch(normalizeHeadlineKpi(selectedKPI)) {
      case 'Staff Adequacy Score':
      case 'Productivity Achievement':
      case 'Productivity Achievement Score':
        return ['District', 'Offices', 'Total Staff', 'Score', 'Target', 'Variance', 'Trend', 'Status'];
      case 'Vacancy Impact':
        return ['District', 'Offices', 'Total Staff', 'Score', 'Target', 'Variance', 'Trend', 'Status'];
      case 'Volume Achievement':
        return ['District', 'Offices', 'Total Staff', 'Total Disbursed', 'Target', 'Score', 'Status'];
      case 'Portfolio quality':
        return ['District', 'Offices', 'Outstanding', 'Overdue', 'Score', 'Status'];
      case 'Vetting compliance':
        return ['District', 'Offices', 'Avg Score', 'Weight', 'PP', 'Target', 'Status'];
      case 'Collection Efficiency':
        return ['District', 'Offices', 'Collections', 'Benchmark', 'Weight', 'Avg Score', 'Status'];
      case 'Revenue yield per product':
        return ['District', 'Offices', 'Target', 'Weight', 'Avg Score', 'PP', 'Status'];
      case 'Product distribution mix':
        return ['District', 'Offices', 'Avg HHI', 'Weight', 'PP', 'Status'];
      case 'Product risk contribution':
      case 'Default rate (branch, province, institutional)':
      case 'Risk migration trends':
      case 'Default aging analysis':
        return ['District', 'Offices', 'Avg Score', 'Weight', 'PP', 'Status'];
      case 'Recovery rate within 3 months':
        return ['District', 'Offices', 'Benchmark', 'Weight', 'Avg Score', 'PP', 'Status'];
      case 'Revenue achievement':
        return ['District', 'Offices', 'Period', 'Expected', 'Avg Score', 'Weight', 'PP', 'Status'];
      case 'Margin alignment with strategy':
        return ['District', 'Offices', 'Period', 'Target', 'Avg Score', 'Weight', 'PP', 'Status'];
      case 'Profitability contribution':
        return ['District', 'Offices', 'Period', 'Co. Net Contrib', 'Avg Score', 'Weight', 'PP', 'Status'];
      case 'Portfolio Load Balance':
        return ['District', 'Offices', 'Total Staff', 'Score', 'Target', 'Variance', 'Trend', 'Status'];
      case 'Growth trajectory alignment':
        return ['District', 'Offices', 'Benchmark', 'Weight', 'Avg Score', 'PP', 'Status'];
      case 'Cash Position Score':
        return ['District', 'Offices', 'Residual Cash', 'Net Cash Position', 'Min Loan Target', 'Defaults', 'Overall Score'];
      default:
        return ['District', 'Score', 'Status'];
    }
  }, [selectedKPI]);

  if (
    districtsLoading
    || dataLoading
    || ((selectedKPI === 'Staff Adequacy Score' || selectedKPI === 'Portfolio Load Balance' || selectedKPI === 'Volume Achievement' || isHeadlineKpi(selectedKPI)) && officesLoading)
  ) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <div className="relative">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-blue-200 dark:border-blue-800"></div>
          <div className="absolute top-0 left-0 animate-spin rounded-full h-12 w-12 border-4 border-transparent border-t-blue-500 border-r-blue-500" style={{ animationDirection: 'reverse', animationDuration: '1s' }}></div>
        </div>
        <span className="mt-4 text-gray-600 dark:text-gray-300 animate-pulse">
          {districtsLoading ? 'Loading districts...' : 'Loading performance data...'}
        </span>
      </div>
    );
  }

  const error = districtsError || dataError;
  if (error && districts.length === 0) {
    return (
      <div className="text-red-600 dark:text-red-400 py-8 text-center">
        Error loading districts: {error}
      </div>
    );
  }

  if (districts.length === 0) {
    return (
      <div className="text-gray-600 dark:text-gray-400 py-8 text-center">
        No districts found for {provinceName}.
        <div className="mt-4">
          <button 
            onClick={onBack}
            className="text-blue-500 hover:text-blue-600 dark:text-blue-400 dark:hover:text-blue-300"
          >
            ← Back to Provinces
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center mb-4">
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
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Districts in {provinceName}</h3>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            Province Average: <span className="font-semibold text-blue-600 dark:text-blue-400">{calculateProvinceAvg}</span>
          </p>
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
                    <p><strong>Drill Context:</strong> District aggregated view of staffing adequacy across branches in this district.</p>
                  </div>
                ) : selectedKPI === 'Cash Position Score' ? (
                  <div className="text-sm text-gray-600 dark:text-gray-400 space-y-2">
                    <p><strong>Residual Cash:</strong> Remaining cash after obligations</p>
                    <p><strong>Net Cash Position:</strong> Cash inflow minus outflow</p>
                    <p><strong>Min Loan Target:</strong> Minimum loan portfolio target</p>
                    <p><strong>Defaults:</strong> Count of defaulted loans</p>
                    <p><strong>Overall Score:</strong> Composite cash health score (0-100)</p>
                    <p><strong>Data Source:</strong> Cash Health API hierarchy (National → Province → District)</p>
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
              {tableHeaders.map(header => (
                <th key={header} className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">{header}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
            {sortedDistricts.map((district, index) => {
              const data = districtData[district.id];
              let rowData: React.ReactNode[] = [];
              let status: 'good' | 'warning' | 'critical' = 'warning';

              // Determine background color based on ranking
              let bgColor = '';
              if (index < 3) {
                // Top 3 performers
                bgColor = 'bg-green-50 dark:bg-green-900/20';
              } else if (index < 7) {
                // Next 4 performers (positions 4-7)
                bgColor = 'bg-yellow-50 dark:bg-yellow-900/20';
              }

              if (data) {
                switch(normalizeHeadlineKpi(selectedKPI)) {
                   case 'Staff Adequacy Score':
                   case 'Productivity Achievement':
                   case 'Productivity Achievement Score': {
                     const officesCount = district.offices_count || 0;
                      const totalStaff = selectedKPI === 'Productivity Achievement' || selectedKPI === 'Productivity Achievement Score'
                        ? getActualLCs(data)
                        : data.total_staff ?? getActualLCs(data);
                     const rawScore = data.average_normalized_score;
                     const score = rawScore == null ? NaN : Number.parseFloat(String(rawScore));
                     const target = '90%';
                     if (!Number.isFinite(score)) {
                       rowData = [
                         district.name,
                         officesCount,
                         totalStaff,
                         '--',
                         target,
                         '--',
                         <span key="trend" className={getTrendBadge('→')}>→</span>
                       ];
                       break;
                     }
                     const varianceNum = score - 90;
                     const variance = varianceNum >= 0 ? `+${varianceNum.toFixed(2)}%` : `${varianceNum.toFixed(2)}%`;
                     const trend: '↑' | '↓' | '→' = score >= 90 ? '↑' : score >= 70 ? '→' : '↓';
                     status = score >= 90 ? 'good' : score >= 70 ? 'warning' : 'critical';
                      rowData = [
                        district.name,
                        officesCount,
                        totalStaff,
                        `${score.toFixed(2)}%`,
                        target,
                        <span key="variance" className={getVarianceColor(variance)}>{variance}</span>,
                        <span key="trend" className={getTrendBadge(trend)}>{trend}</span>
                      ];
                      break;
                    }
                    case 'Vacancy Impact': {
                      const score = parseFloat(data.average_normalized_score || '0') * 100;
                      const totalStaff = data.total_staff ?? getActualLCs(data);
                      status = score <= 10 ? 'good' : score <= 20 ? 'warning' : 'critical';
                      const target = '0%';
                      const varianceNum = score - 0;
                      const variance = `${varianceNum.toFixed(2)}%`;
                      const trend: '↑' | '↓' | '→' = score <= 10 ? '↑' : score <= 20 ? '→' : '↓';
                      rowData = [
                        district.name,
                        district.offices_count || 0,
                        totalStaff,
                        `${score.toFixed(2)}%`,
                        target,
                        <span key="variance" className={getVarianceColor(variance)}>{variance}</span>,
                        <span key="trend" className={getTrendBadge(trend)}>{trend}</span>
                      ];
                      break;
                    }
                    case 'Portfolio Load Balance': {
                      const score = parseFloat(data.average_score || '0');
                      status = score >= 100 ? 'good' : score >= 70 ? 'warning' : 'critical';
                      const target = '100%';
                      const varianceNum = score - 100;
                      const variance = `${varianceNum >= 0 ? '+' : ''}${varianceNum.toFixed(2)}%`;
                      const trend: '↑' | '↓' | '→' = score >= 100 ? '↑' : score >= 70 ? '→' : '↓';
                      rowData = [
                        district.name,
                        district.offices_count || 0,
                        `${score.toFixed(2)}%`,
                        target,
                        <span key="variance" className={getVarianceColor(variance)}>{variance}</span>,
                        <span key="trend" className={getTrendBadge(trend)}>{trend}</span>
                      ];
                      break;
                    }
                  case 'Volume Achievement': {
                    const rawScore = data.average_normalized_score;
                    const score = rawScore == null ? NaN : Number.parseFloat(String(rawScore));
                    status = Number.isFinite(score)
                      ? score >= 100 ? 'good' : score >= 80 ? 'warning' : 'critical'
                      : 'warning';
                    const totalStaff = data.total_staff ?? getActualLCs(data);
                    const totalDisbursement = data.total_disbursement == null
                      ? NaN
                      : Number.parseFloat(String(data.total_disbursement));
                    const totalTarget = data.branch_target ?? '--';
                    rowData = [
                      district.name,
                      data.offices_count ?? district.offices_count ?? 0,
                      totalStaff,
                      Number.isFinite(totalDisbursement) ? totalDisbursement.toLocaleString() : '--',
                      totalTarget,
                      Number.isFinite(score) ? `${score.toFixed(2)}%` : '--'
                    ];
                    break;
                  }
                  case 'Portfolio quality': {
                    const score = Number.parseFloat(String(data.PAR ?? data.average_score));
                    status = !Number.isFinite(score) ? 'warning' : score <= 5 ? 'good' : score <= 10 ? 'warning' : 'critical';
                     rowData = [
                       district.name,
                       district.offices_count || 0,
                       data.total_outstanding || '--',
                       data.overdue_outstanding || '--',
                       Number.isFinite(score) ? `${score.toFixed(2)}%` : '--'
                     ];
                    break;
                  }
                  case 'Product risk contribution': {
                    const score = Number.parseFloat(String(data.defaulted_rate ?? data.average_score));
                    status = !Number.isFinite(score) ? 'warning' : score <= 1 ? 'good' : score <= 1.5 ? 'warning' : 'critical';
                     rowData = [
                       district.name,
                       district.offices_count || 0,
                       Number.isFinite(score) ? score.toFixed(2) : '--',
                       data.weight || '--',
                       data.percentage_point || 0
                     ];
                    break;
                  }
                  case 'Collection Efficiency': {
                    const score = parseFloat(data.average_score || '0');
                    status = score >= 90 ? 'good' : score >= 70 ? 'warning' : 'critical';
                     rowData = [
                       district.name,
                       district.offices_count || 0,
                       data.total_collections || '--',
                       data.benchmark || '--',
                       data.weight || '--',
                       `${score.toFixed(2)}%`
                     ];
                    break;
                  }
                  case 'Revenue yield per product': {
                    const score = Number.parseFloat(String(data.average_score));
                    const target = Number.parseFloat(String(data.target ?? '38.2'));
                    status = !Number.isFinite(score) ? 'warning' : score >= target ? 'good' : score >= target * 0.9 ? 'warning' : 'critical';
                     rowData = [
                       district.name,
                       district.offices_count || 0,
                       data.target || '--',
                       data.weight || '--',
                       Number.isFinite(score) ? `${score.toFixed(2)}%` : '--',
                       data.percentage_point || 0
                     ];
                    break;
                  }
                  case 'Product distribution mix': {
                    const score = Number.parseFloat(String(data.average_HHI));
                    status = !Number.isFinite(score) ? 'warning' : score < 0.3 ? 'good' : score < 0.4 ? 'warning' : 'critical';
                     rowData = [
                       district.name,
                       district.offices_count || 0,
                       Number.isFinite(score) ? score.toFixed(3) : '--',
                       data.weight || '--',
                       data.percentage_point || 0
                     ];
                    break;
                  }
                  case 'Default rate (branch, province, institutional)':
                  case 'Risk migration trends':
                  case 'Default aging analysis': {
                    const score = Number.parseFloat(String(data.average_score));
                    const target = Number.parseFloat(String(data.target ?? (
                      normalizeHeadlineKpi(selectedKPI) === 'Default rate (branch, province, institutional)'
                        ? '15'
                        : normalizeHeadlineKpi(selectedKPI) === 'Risk migration trends' ? '20' : '43.95'
                    )));
                    status = !Number.isFinite(score) ? 'warning' : score <= target ? 'good' : score <= target * 1.1 ? 'warning' : 'critical';
                     rowData = [
                       district.name,
                       district.offices_count || 0,
                       Number.isFinite(score) ? `${score.toFixed(2)}%` : '--',
                       data.weight || '--',
                       data.percentage_point || 0
                     ];
                    break;
                  }
                  case 'Recovery rate within 3 months': {
                    const score = Number.parseFloat(String(data.average_score));
                    status = !Number.isFinite(score) ? 'warning' : score >= 100 ? 'good' : score >= 90 ? 'warning' : 'critical';
                     rowData = [
                       district.name,
                       district.offices_count || 0,
                       data.benchmark || '--',
                       data.weight || '--',
                       Number.isFinite(score) ? `${score.toFixed(2)}%` : '--',
                       data.percentage_point || 0
                     ];
                    break;
                  }
                  case 'Revenue achievement': {
                    const score = Number.parseFloat(String(data.average_score));
                    status = !Number.isFinite(score) ? 'warning' : score >= 100 ? 'good' : score >= 90 ? 'warning' : 'critical';
                     rowData = [
                       district.name,
                       district.offices_count || 0,
                       data.period || '--',
                       data.expected_revenue || '--',
                       Number.isFinite(score) ? `${score.toFixed(2)}%` : '--',
                       data.weight || '--',
                       data.percentage_point || 0
                     ];
                    break;
                  }
                  case 'Margin alignment with strategy': {
                    const score = Number.parseFloat(String(data.average_score));
                    const target = Number.parseFloat(String(data.target ?? '55'));
                    status = !Number.isFinite(score) ? 'warning' : score <= target ? 'good' : score <= target * 1.1 ? 'warning' : 'critical';
                     rowData = [
                       district.name,
                       district.offices_count || 0,
                       data.period || '--',
                       data.target || '--',
                       Number.isFinite(score) ? `${score.toFixed(2)}%` : '--',
                       data.weight || '--',
                       data.percentage_point || 0
                     ];
                    break;
                  }
                  case 'Profitability contribution': {
                    const score = Number.parseFloat(String(data.average_score ?? data.score).replace('%', ''));
                    status = !Number.isFinite(score) ? 'warning' : score >= 90 ? 'good' : score >= 70 ? 'warning' : 'critical';
                     rowData = [
                       district.name,
                       district.offices_count || 0,
                       data.period || '--',
                       data.company_net_contribution || '--',
                       Number.isFinite(score) ? `${score.toFixed(2)}%` : '--',
                       data.weight || '--',
                       data.percentage_point || 0
                     ];
                    break;
                   }
                      case 'Growth trajectory alignment': {
                      const score = Number.parseFloat(String(data.average_score ?? data.score));
                        status = !Number.isFinite(score) ? 'warning' : score >= 2.5 ? 'good' : score >= 0 ? 'warning' : 'critical';
                      rowData = [
                        district.name,
                        data.offices_count ?? district.offices_count ?? 0,
                        '≥2.5% MoM growth',
                        data.weight || '--',
                        Number.isFinite(score) ? `${score.toFixed(2)}%` : '--',
                        data.percentage_point ?? '--'
                      ];
                      break;
                    }
                    case 'Cash Position Score': {
                      const financials = data?.financials || {};
                      // office_count comes from the districtHealth envelope; fall back to offices array length
                      const officesCount = data?.office_count
                        ?? (Array.isArray(data?.offices) ? data.offices.length : 0);
                      rowData = [
                        district.name,
                        officesCount,
                        financials.residual_cash ?? '--',
                        financials.net_cash_position ?? '--',
                        financials.minimum_loan_target ?? '--',
                        financials.defaults ?? '--',
                        data.scores?.overall ?? '--',
                      ];
                      status = (data.scores?.overall ?? 0) >= 80 ? 'good' : (data.scores?.overall ?? 0) >= 60 ? 'warning' : 'critical';
                      break;
                    }
                    case 'Portfolio Load Balance': {
                      const totalStaff = data.total_staff ?? getActualLCs(data);
                      const rawScore = data.average_score;
                      const score = rawScore == null ? NaN : Number.parseFloat(String(rawScore));
                      const target = 'K300k-K380k';
                      if (!Number.isFinite(score)) {
                        rowData = [
                          district.name,
                          data.offices_count ?? district.offices_count ?? 0,
                          totalStaff,
                          '--',
                          target,
                          '--',
                          <span key="trend" className={getTrendBadge('→')}>→</span>
                        ];
                        break;
                      }
                      status = score >= 100 ? 'good' : score >= 70 ? 'warning' : 'critical';
                      const varianceNum = score - 100;
                      const variance = `${varianceNum >= 0 ? '+' : ''}${varianceNum.toFixed(2)}%`;
                      const trend: '↑' | '↓' | '→' = score >= 100 ? '↑' : score >= 70 ? '→' : '↓';
                       rowData = [
                         district.name,
                         data.offices_count ?? district.offices_count ?? 0,
                         totalStaff,
                         `${score.toFixed(2)}%`,
                         target,
                         <span key="variance" className={getVarianceColor(variance)}>{variance}</span>,
                         <span key="trend" className={getTrendBadge(trend)}>{trend}</span>
                       ];
                       break;
                     }
                  default:
                    rowData = [district.name, 'No Data', '--'];
                }
              } else {
                rowData = [district.name, ...Array(tableHeaders.length - 2).fill('--')];
              }

              return (
                <tr
                  key={district.id}
                  className={`${bgColor} hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer transition-colors`}
                  onClick={() => onDistrictClick(district.id)}
                >
                  {rowData.map((cell, idx) => (
                    <td key={idx} className={`px-4 py-2 text-sm ${idx === 0 ? 'font-medium text-gray-900 dark:text-white' : 'text-gray-500 dark:text-gray-400'} ${idx === 2 ? 'font-semibold text-gray-900 dark:text-white' : ''}`}>
                      {cell}
                    </td>
                  ))}
                  <td className="px-4 py-2">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${getStatusBadge(status)}`}>
                      {status.toUpperCase()}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
