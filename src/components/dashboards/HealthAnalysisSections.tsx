'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Suggestion } from '@/lib/kpiThresholds';
import type {
  HealthAreaFinding,
  HealthGuidanceRequest,
  HealthGuidanceResponse,
  HealthMetricSnapshot,
} from '@/types/healthGuidance';

export interface RecommendedAction {
  timeframe: 'immediate' | '7days' | '30days';
  description: string;
}

interface HealthAnalysisSectionsProps {
  userLevel: 'institution' | 'province' | 'district' | 'branch' | 'consultant';
  userLevelLabel: string;
  parameters: any[];
  keyMetrics?: any[];
  recentActivities?: any[];
  overallScore?: number;
  overallInstAvg?: number;
  overallTarget?: number;
  staffAdequacyData?: any;
  productivityAchievementData?: any;
  vacancyImpactData?: any;
  volumeAchievementData?: any;
  loanPortfolioLoadData?: any;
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
  aboveThresholdRiskData?: any;
  belowThresholdRiskData?: any;
  approvedExceptionRatioData?: any;
  suggestions?: Suggestion[];
  headlineMetrics: HealthMetricSnapshot[];
  supportingMetrics: HealthMetricSnapshot[];
  isLoading?: boolean;
}

const SEVERITY_RANK: Record<Suggestion['severity'], number> = {
  critical: 0,
  warning: 1,
  info: 2,
  good: 3,
};

function HealthAnalysisSections({
  userLevel,
  userLevelLabel,
  parameters,
  keyMetrics = [],
  recentActivities = [],
  overallScore,
  overallInstAvg,
  overallTarget,
  staffAdequacyData,
  productivityAchievementData,
  vacancyImpactData,
  volumeAchievementData,
  loanPortfolioLoadData,
  collectionEfficiencyData,
  efficiencyRatioData,
  growthTrajectoryData,
  longTermDelinquencyData,
  month1DefaultPerformanceData,
  month3RecoveryAchievementsData,
  portfolioQualityData,
  productDiversificationData,
  productRiskScoreData,
  rollRateControlData,
  yieldAchievementsData,
  revenueAchievementsData,
  profitabilityContributionData,
  cashPositionData,
  aboveThresholdRiskData,
  belowThresholdRiskData,
  approvedExceptionRatioData,
  suggestions = [],
  headlineMetrics,
  supportingMetrics,
  isLoading = false,
}: HealthAnalysisSectionsProps) {
  const [isGuidanceOpen, setGuidanceOpen] = useState(false);
  const [isGuidanceLoading, setGuidanceLoading] = useState(false);
  const [guidanceError, setGuidanceError] = useState<string | null>(null);
  const [guidance, setGuidance] = useState<HealthGuidanceResponse | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const autoOpenedRef = useRef(false);

  // Derive recommended actions automatically from the centralised suggestions engine.
  // This covers every headline + supporting KPI with no hardcoded figures.
  const recommendedActions = useMemo((): RecommendedAction[] => {
    return [...suggestions]
      .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity])
      .map((s): RecommendedAction => {
        let timeframe: RecommendedAction['timeframe'] = '30days';
        if (s.severity === 'critical') timeframe = 'immediate';
        else if (s.severity === 'warning') timeframe = '7days';
        return {
          timeframe,
          description: `${s.metric}: ${s.recommendation}`,
        };
      });
  }, [suggestions]);

  const healthRequest = useMemo<HealthGuidanceRequest>(() => {
    const metricSnapshots = [...headlineMetrics, ...supportingMetrics];
    const poorMetrics = metricSnapshots.filter((metric) =>
      metric.status === 'critical' || metric.status === 'warning'
    );
    const findings: HealthAreaFinding[] = poorMetrics.flatMap((metric) => {
      const normalizedName = metric.name.toLowerCase().replace(/[^a-z0-9]/g, '');
      const relatedSuggestions = suggestions.filter((suggestion) => {
        const suggestionName = suggestion.metric.toLowerCase().replace(/[^a-z0-9]/g, '');
        return suggestionName === normalizedName
          || suggestionName.includes(normalizedName)
          || normalizedName.includes(suggestionName);
      });
      const areas = new Set<string>();

      for (const suggestion of relatedSuggestions) {
        const location = suggestion.location;
        const parentPath = [
          location?.provinceName,
          location?.districtName,
        ].filter((part): part is string => Boolean(part));
        if (location?.branchName) {
          areas.add([...parentPath, location.branchName].join(' > '));
        } else if (parentPath.length) {
          areas.add(parentPath.join(' > '));
        }
        for (const attribution of suggestion.attribution ?? []) {
          if (attribution.branchName) {
            areas.add([...parentPath, attribution.branchName].join(' > '));
          }
        }
      }

      if (areas.size === 0) return [];
      return [{
        id: metric.id,
        category: metric.category,
        metric: metric.name,
        actual: metric.actual,
        target: metric.target,
        severity: metric.status as HealthAreaFinding['severity'],
        areas: [...areas].slice(0, 12),
      }];
    });

    return {
      level: userLevel,
      scopeLabel: userLevelLabel,
      overallScore: typeof overallScore === 'number' && Number.isFinite(overallScore)
        ? Math.max(0, Math.min(100, overallScore))
        : null,
      headlineMetrics: headlineMetrics.slice(0, 12),
      supportingMetrics: supportingMetrics.slice(0, 40),
      findings: findings.slice(0, 40),
    };
  }, [headlineMetrics, supportingMetrics, suggestions, userLevel, userLevelLabel, overallScore]);

  useEffect(() => {
    if (isLoading || (healthRequest.headlineMetrics.length === 0 && healthRequest.supportingMetrics.length === 0)) return;

    if (!autoOpenedRef.current) {
      autoOpenedRef.current = true;
      setGuidanceOpen(true);
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setGuidanceLoading(true);
      setGuidanceError(null);
      setGuidance(null);

      try {
        const response = await fetch('/api/ai/health-guidance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(healthRequest),
          signal: controller.signal,
        });
        const result = await response.json() as Partial<HealthGuidanceResponse> & { error?: string };
        if (!response.ok) {
          throw new Error(result.error || `Health guidance request failed (${response.status})`);
        }
        if (typeof result.summary !== 'string' || !Array.isArray(result.recommendations)) {
          throw new Error('The AI health guidance response was invalid');
        }
        if (!controller.signal.aborted) setGuidance(result as HealthGuidanceResponse);
      } catch (error) {
        if (!controller.signal.aborted) {
          setGuidanceError(error instanceof Error ? error.message : 'AI health guidance could not be loaded');
        }
      } finally {
        if (!controller.signal.aborted) setGuidanceLoading(false);
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [healthRequest, isLoading, retryCount]);

  const recommendationsByFinding = useMemo(
    () => new Map((guidance?.recommendations ?? []).map((item) => [item.findingId, item])),
    [guidance],
  );

  const renderAIHealthGuidance = () => {
    const showPanel = isGuidanceOpen;
    const findings = healthRequest.findings;
    return (
      <div className="fixed bottom-4 right-4 z-[120]">
        <section
          id="ai-health-guidance-dialog"
          role="dialog"
          aria-labelledby="ai-health-guidance-title"
          aria-modal="false"
          inert={!showPanel}
          className={`absolute bottom-14 right-0 flex max-h-[min(75vh,42rem)] w-[min(92vw,30rem)] flex-col overflow-hidden rounded-xl border border-purple-200 bg-white shadow-2xl transition-all duration-300 dark:border-purple-800 dark:bg-gray-900 ${
            showPanel
              ? 'translate-y-0 opacity-100'
              : 'pointer-events-none translate-y-4 opacity-0'
          }`}
          aria-hidden={!showPanel}
        >
          <header className="flex items-start justify-between gap-3 border-b border-gray-200 bg-purple-50 px-4 py-3 dark:border-gray-700 dark:bg-purple-950/40">
            <div>
              <h3 id="ai-health-guidance-title" className="text-sm font-semibold text-gray-900 dark:text-white">
                AI Health Insights
              </h3>
              <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-400">{userLevelLabel}</p>
            </div>
            <button
              type="button"
              onClick={() => setGuidanceOpen(false)}
              aria-label="Close AI health insights"
              className="rounded p-1 text-gray-500 hover:bg-white hover:text-gray-900 dark:hover:bg-gray-800 dark:hover:text-white"
            >
              ×
            </button>
          </header>

          <div className="space-y-4 overflow-y-auto p-4">
            {isGuidanceLoading && (
              <p role="status" className="text-sm text-gray-600 dark:text-gray-300">
                Analyzing the calculated KPI scores and threshold findings…
              </p>
            )}
            {guidanceError && (
              <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                <p>AI recommendations are unavailable. The calculated KPI findings below remain available.</p>
                <p className="mt-1 text-xs">{guidanceError}</p>
                <button
                  type="button"
                  onClick={() => setRetryCount((count) => count + 1)}
                  className="mt-2 font-semibold underline"
                >
                  Retry
                </button>
              </div>
            )}
            {guidance && (
              <p className="text-sm leading-6 text-gray-700 dark:text-gray-200">{guidance.summary}</p>
            )}
            {findings.length > 0 ? (
              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  Below-threshold areas
                </h4>
                <ul className="space-y-2">
                  {findings.map((finding) => {
                    const recommendation = recommendationsByFinding.get(finding.id);
                    return (
                      <li key={finding.id} className="rounded-lg border border-gray-200 p-3 dark:border-gray-700">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-gray-900 dark:text-white">
                              {finding.metric}
                            </p>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                              {finding.category} · {finding.actual} vs target {finding.target}
                            </p>
                          </div>
                          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            finding.severity === 'critical'
                              ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          }`}>
                            {finding.severity}
                          </span>
                        </div>
                        <p className="mt-2 text-xs text-gray-600 dark:text-gray-300">
                          {finding.areas.length > 0
                            ? `Areas: ${finding.areas.join(', ')}`
                            : 'No location-level breakdown was returned for this metric.'}
                        </p>
                        {recommendation && (
                          <p className="mt-2 text-sm text-gray-700 dark:text-gray-200">
                            <span className="font-medium">AI action:</span> {recommendation.action}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : (
              !isGuidanceLoading && (
                <p className="text-sm text-gray-600 dark:text-gray-300">
                  No below-threshold KPI areas with location-level detail are available.
                </p>
              )
            )}
          </div>
        </section>

        <button
          type="button"
          onClick={() => setGuidanceOpen((open) => !open)}
          aria-expanded={showPanel}
          aria-controls="ai-health-guidance-dialog"
          className="flex items-center gap-2 rounded-full bg-purple-700 px-4 py-2.5 text-sm font-semibold text-white shadow-lg hover:bg-purple-800 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-2"
        >
          <span aria-hidden="true">✦</span>
          {showPanel ? 'Hide health insights' : 'AI health insights'}
          {findings.length > 0 && (
            <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs">{findings.length}</span>
          )}
        </button>
      </div>
    );
  };

  // Render KPI threshold-based suggestions (fully automatic across all headline + supporting metrics)
  const renderKPISuggestions = () => {
    if (isLoading) {
      return (
        <div className="bg-white dark:bg-gray-800 rounded-lg p-4 shadow-sm border border-purple-200 dark:border-purple-800 md:col-span-2">
          <h4 className="text-sm font-semibold text-purple-600 dark:text-purple-400 mb-3">
            🎯 KPI THRESHOLD SUGGESTIONS
          </h4>
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="p-3 rounded-lg border-l-4 border-gray-200 dark:border-gray-700">
                <div className="animate-pulse space-y-2">
                  <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-3/4"></div>
                  <div className="h-3 bg-gray-200 dark:bg-gray-700 rounded w-full"></div>
                  <div className="h-3 bg-gray-200 dark:bg-gray-700 rounded w-5/6"></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    const critical = suggestions.filter((s) => s.severity === 'critical');
    const warnings = suggestions.filter((s) => s.severity === 'warning');
    const infos = suggestions.filter((s) => s.severity === 'info');
    const visible = [...critical, ...warnings, ...infos];

    if (visible.length === 0) return null;

    const severityIcon = (sev: Suggestion['severity']) => {
      switch (sev) {
        case 'critical': return '🔴';
        case 'warning': return '🟠';
        case 'info': return '🔵';
        default: return '🟢';
      }
    };

    const locationLabel = (s: Suggestion) => {
      if (!s.location) return '';
      const parts: string[] = [];
      if (s.location.provinceName) parts.push(`${s.location.provinceName} Province`);
      if (s.location.districtName) parts.push(s.location.districtName);
      if (s.location.branchName) parts.push(s.location.branchName);
      if (s.location.consultantName) parts.push(s.location.consultantName);
      return parts.length ? ` · ${parts.join(' > ')}` : '';
    };

    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg p-4 shadow-sm border border-purple-200 dark:border-purple-800 md:col-span-2">
        <h4 className="text-sm font-semibold text-purple-600 dark:text-purple-400 mb-3">
          🎯 KPI THRESHOLD SUGGESTIONS
        </h4>
        <div className="space-y-3">
          {visible.map((s) => (
            <div
              key={s.id}
              className={`p-3 rounded-lg border-l-4 ${
                s.severity === 'critical'
                  ? 'border-red-500 bg-red-50 dark:bg-red-900/10'
                  : s.severity === 'warning'
                  ? 'border-yellow-500 bg-yellow-50 dark:bg-yellow-900/10'
                  : 'border-blue-500 bg-blue-50 dark:bg-blue-900/10'
              }`}
            >
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div className="flex-1">
                  <p className="text-sm font-semibold text-gray-900 dark:text-white">
                    {severityIcon(s.severity)} {s.metric}
                    <span className="ml-2 text-xs font-normal text-gray-500 dark:text-gray-400">
                      {s.actual} vs target {s.target}
                    </span>
                  </p>
                  <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">{s.finding}</p>
                  <p className="mt-1 text-sm text-gray-700 dark:text-gray-200">
                    <span className="font-medium">Recommendation:</span> {s.recommendation}
                  </p>
                  {s.details && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{s.details}</p>}
                  {locationLabel(s) && (
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">📍{locationLabel(s)}</p>
                  )}
                </div>
                {s.severity !== 'info' && (
                  <span className="text-xs font-semibold uppercase px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300">
                    {s.severity}
                  </span>
                )}
              </div>

              {s.attribution && s.attribution.length > 0 && (
                <div className="mt-3 overflow-x-auto">
                  <table className="min-w-full text-xs text-gray-600 dark:text-gray-400">
                    <thead>
                      <tr>
                        <th className="text-left px-2 py-1">Branch / Office</th>
                        <th className="text-left px-2 py-1">Issue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {s.attribution.map((a, i) => (
                        <tr key={i} className="border-t border-gray-200 dark:border-gray-700">
                          <td className="px-2 py-1">{a.branchName || `Branch ${a.branchId}`}</td>
                          <td className="px-2 py-1">
                            {a.issues.map((iss, j) => (
                              <span key={j} className="block">{iss}</span>
                            ))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {s.consultantAttribution && s.consultantAttribution.length > 0 && (
                <div className="mt-3 overflow-x-auto">
                  <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Root-cause loan consultant users:</p>
                  <table className="min-w-full text-xs text-gray-600 dark:text-gray-400">
                    <thead>
                      <tr>
                        <th className="text-left px-2 py-1">Consultant</th>
                        <th className="text-left px-2 py-1">Office</th>
                        <th className="text-left px-2 py-1">Value / Issue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {s.consultantAttribution.map((c, i) => (
                        <tr key={i} className="border-t border-gray-200 dark:border-gray-700">
                          <td className="px-2 py-1">{c.consultantName || `LC ${c.consultantId}`}</td>
                          <td className="px-2 py-1">{c.officeName || c.officeId}</td>
                          <td className="px-2 py-1">{c.value} — {c.issue}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Recommended Actions (derived from the automatic suggestions) */}
        {(userLevel === 'branch' || userLevel === 'province')}

        {/* KPI Threshold Suggestions (automatic, all headline + supporting metrics) */}
        {renderKPISuggestions()}
      </div>
      {renderAIHealthGuidance()}
    </>
  );
}

export default HealthAnalysisSections;
