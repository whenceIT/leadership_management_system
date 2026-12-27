'use client';

import { useState, useEffect } from 'react';
import { useOffice } from '@/hooks/useOffice';
import { ProvinceService } from '@/services/ProvinceService';
import { fetchProvincialStaffAdequacyPerformance } from '@/services/StaffAdequacyService';
import { fetchProvincialProductivityAchievement } from '@/services/ProductivityAchievementService';
import { fetchProvincialVacancyImpact } from '@/services/VacancyImpactService';
import { fetchLoanPortfolioLoadForOffices } from '@/services/LoanPortfolioLoadService';
import { fetchVolumeAchievementForOffices } from '@/services/VolumeAchievementService';
import { fetchProvincialPortfolioQuality } from '@/services/PortfolioQualityService';
import { fetchProvincialMonth1DefaultPerformance } from '@/services/Month1DefaultPerformanceService';
import { fetchProvincialCollectionEfficiency } from '@/services/CollectionEfficiencyService';
import { fetchProvincialProductRiskScore } from '@/services/ProductRiskScoreService';
import { fetchProvincialProductDiversification } from '@/services/ProductDiversificationService';
import { fetchProvincialYieldAchievements } from '@/services/YieldAchievementsService';
import { fetchProvincialEfficiencyRatio } from '@/services/EfficiencyRatioService';
import { fetchProvincialLongTermDelinquency } from '@/services/LongTermDelinquencyService';
import { fetchProvincialMonth3RecoveryAchievements } from '@/services/Month3RecoveryAchievementsService';
import { fetchProvincialRollRateControl } from '@/services/RollRateControlService';
import { fetchProvincialGrowthTrajectory } from '@/services/GrowthTrajectoryService';
import { fetchProvincialRevenueAchievements } from '@/services/RevenueAchievementsService';
import { fetchProvincialProfitabilityContribution } from '@/services/ProfitabilityContributionService';
import { fetchProvincialCashPosition, fetchCashHealthProvince } from '@/services/CashPositionService';
import { fetchHeadlineKpiForOffices, isHeadlineKpi } from '@/services/HeadlineKpiRollupService';

export interface ProvincialData {
  [provinceId: number]: any;
}

export function useProvincialData(selectedKPI: string | null) {
  const { offices, loading: officesLoading } = useOffice();
  const [provincialData, setProvincialData] = useState<ProvincialData>({});
  const [provinces, setProvinces] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load provinces with office counts on component mount
  useEffect(() => {
    const loadProvinces = async () => {
      try {
        const provinceService = ProvinceService.getInstance();
        const provincesList = await provinceService.getProvincesWithOfficeCounts(selectedKPI === 'Staff Adequacy Score');
        setProvinces(provincesList);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load provinces');
      }
    };

    loadProvinces();
  }, [selectedKPI]);

  // Fetch provincial data for all provinces when KPI is selected
  useEffect(() => {
    const fetchData = async () => {
      if (!selectedKPI) return;
      if ((selectedKPI === 'Portfolio Load Balance' || selectedKPI === 'Volume Achievement' || isHeadlineKpi(selectedKPI)) && officesLoading) return;

      setLoading(true);
      setError(null);
      const newProvincialData: ProvincialData = {};

      try {
        for (const province of provinces) {
          try {
            const provinceOffices = offices.filter(office => String(office.provinceId) === String(province.id));
            const headlineMetricData = await fetchHeadlineKpiForOffices(
              provinceOffices.map(office => office.id),
              selectedKPI
            );
            if (headlineMetricData) {
              newProvincialData[province.id] = headlineMetricData;
              continue;
            }

            if (selectedKPI === 'Staff Adequacy Score') {
              const data = await fetchProvincialStaffAdequacyPerformance(province.id);
              newProvincialData[province.id] = data;
            } else if (selectedKPI === 'Productivity Achievement' || selectedKPI === 'Productivity Achievement Score') {
              const data = await fetchProvincialProductivityAchievement(province.id);
              newProvincialData[province.id] = data;
            } else if (selectedKPI === 'Vacancy Impact') {
              const [vacancyImpactData, staffAdequacyData] = await Promise.all([
                fetchProvincialVacancyImpact(province.id),
                fetchProvincialStaffAdequacyPerformance(province.id)
              ]);
              newProvincialData[province.id] = {
                ...vacancyImpactData,
                total_staff: staffAdequacyData.total_staff
              };
            } else if (selectedKPI === 'Portfolio Load Balance') {
              const [portfolioLoadData, staffAdequacyData] = await Promise.all([
                fetchLoanPortfolioLoadForOffices(provinceOffices.map(office => office.id)),
                fetchProvincialStaffAdequacyPerformance(province.id)
              ]);
              newProvincialData[province.id] = {
                ...portfolioLoadData,
                total_staff: staffAdequacyData.total_staff
              };
            } else if (selectedKPI === 'Volume Achievement') {
              const [volumeAchievementData, staffAdequacyData] = await Promise.all([
                fetchVolumeAchievementForOffices(provinceOffices.map(office => office.id)),
                fetchProvincialStaffAdequacyPerformance(province.id)
              ]);
              newProvincialData[province.id] = {
                ...volumeAchievementData,
                total_staff: staffAdequacyData.total_staff
              };
            } else if (selectedKPI === 'Portfolio quality') {
              const data = await fetchProvincialPortfolioQuality(province.id);
              newProvincialData[province.id] = data;
            } else if (selectedKPI === 'Default contribution') {
              const data = await fetchProvincialMonth1DefaultPerformance(province.id);
              newProvincialData[province.id] = data;
            } else if (selectedKPI === 'Collections efficiency') {
              const data = await fetchProvincialCollectionEfficiency(province.id);
              newProvincialData[province.id] = data;
            } else if (selectedKPI === 'Vetting compliance') {
              const data = await fetchProvincialProductRiskScore(province.id);
              newProvincialData[province.id] = data;
            } else if (selectedKPI === 'Product distribution mix') {
              const data = await fetchProvincialProductDiversification(province.id);
              newProvincialData[province.id] = data;
            } else if (selectedKPI === 'Revenue yield per product') {
              const data = await fetchProvincialYieldAchievements(province.id);
              newProvincialData[province.id] = data;
            } else if (selectedKPI === 'Product risk contribution') {
              const data = await fetchProvincialProductRiskScore(province.id);
              newProvincialData[province.id] = data;
            } else if (selectedKPI === 'Margin alignment with strategy') {
              const data = await fetchProvincialEfficiencyRatio(province.id);
              newProvincialData[province.id] = data;
            } else if (selectedKPI === 'Default rate (branch, province, institutional)') {
              const data = await fetchProvincialMonth1DefaultPerformance(province.id);
              newProvincialData[province.id] = data;
            } else if (selectedKPI === 'Default aging analysis') {
              const data = await fetchProvincialLongTermDelinquency(province.id);
              newProvincialData[province.id] = data;
            } else if (selectedKPI === 'Recovery rate within 1 month' || selectedKPI === 'Recovery rate within 3 months') {
              const data = await fetchProvincialMonth3RecoveryAchievements(province.id);
              newProvincialData[province.id] = data;
            } else if (selectedKPI === 'Risk migration trends') {
              const data = await fetchProvincialRollRateControl(province.id);
              newProvincialData[province.id] = data;
            } else if (selectedKPI === 'Branch revenue' || selectedKPI === 'Growth trajectory alignment') {
              const data = await fetchProvincialGrowthTrajectory(province.id);
              newProvincialData[province.id] = data;
            } else if (selectedKPI === 'Cost-to-income ratios') {
              const data = await fetchProvincialEfficiencyRatio(province.id);
              newProvincialData[province.id] = data;
            } else if (selectedKPI === 'Institutional average performance') {
              const data = await fetchProvincialProductivityAchievement(province.id);
              newProvincialData[province.id] = data;
            } else if (selectedKPI === 'Revenue achievement') {
              const data = await fetchProvincialRevenueAchievements(province.id);
              newProvincialData[province.id] = data;
            } else if (selectedKPI === 'Profitability contribution') {
              const data = await fetchProvincialProfitabilityContribution(province.id);
              newProvincialData[province.id] = data;
            } else if (selectedKPI === 'Cash Position Score') {
              const data = await fetchCashHealthProvince(province.id);
              newProvincialData[province.id] = data;
            }
            // Add other KPI fetch logic here as needed
          } catch (err) {
            console.error(`Failed to fetch ${selectedKPI} data for province ${province.id}:`, err);
            newProvincialData[province.id] = null;
          }
        }

        setProvincialData(newProvincialData);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to fetch provincial data');
      } finally {
        setLoading(false);
      }
    };

    if (selectedKPI && provinces.length > 0) {
      fetchData();
    }
  }, [selectedKPI, provinces, offices, officesLoading]);

  return {
    provincialData,
    provinces,
    loading: loading || ((selectedKPI === 'Portfolio Load Balance' || selectedKPI === 'Volume Achievement' || (selectedKPI !== null && isHeadlineKpi(selectedKPI))) && officesLoading),
    error
  };
}
