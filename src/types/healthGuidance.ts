export type HealthGuidanceLevel = 'institution' | 'province' | 'district' | 'branch' | 'consultant';
export type HealthMetricStatus = 'critical' | 'warning' | 'good' | 'unknown';

export interface HealthMetricSnapshot {
  id: string;
  category: string;
  name: string;
  actual: string;
  target: string;
  status: HealthMetricStatus;
}

export interface HealthAreaFinding {
  id: string;
  category: string;
  metric: string;
  actual: string;
  target: string;
  severity: 'critical' | 'warning';
  areas: string[];
}

export interface HealthGuidanceRequest {
  level: HealthGuidanceLevel;
  scopeLabel: string;
  overallScore: number | null;
  headlineMetrics: HealthMetricSnapshot[];
  supportingMetrics: HealthMetricSnapshot[];
  findings: HealthAreaFinding[];
}

export interface HealthGuidanceRecommendation {
  findingId: string;
  action: string;
  priority: 'immediate' | '7days' | '30days';
}

export interface HealthGuidanceResponse {
  summary: string;
  recommendations: HealthGuidanceRecommendation[];
  generatedAt: string;
  model: string;
}
