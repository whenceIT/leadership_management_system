import { getOfficeId, getUserRole } from '@/utils/userContext';

export interface OverallScoreCheckpointResponse {
  message: string;
}

export interface ScoreHistoryItem {
  id: number;
  office_id: number;
  score: string;
  type: string;
  created_at: string;
}

export interface ScoreHistoryResponse {
  success: boolean;
  office_id: string;
  count: number;
  data: ScoreHistoryItem[];
}

export interface HeadlineParameter {
  name: string;
  userLevelAvg: string | number;
  institutionalAvg?: string | number;
  target?: string | number;
}

export interface CalculateHeadlineScoreResponse {
  success: boolean;
  overallScore: number;
  institutionalAvg: number;
  headlineScores: Record<string, number>;
  checkpointSaved?: boolean;
  checkpointResponse?: any;
  message?: string;
}

export async function saveOverallScoreCheckpoint(score: number): Promise<OverallScoreCheckpointResponse> {
  const officeId = getOfficeId();
  
  const response = await fetch('https://smartbackend.whencefinancesystem.com/overall-score-checkpoint', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      office_id: officeId,
      score: score,
      type: getUserRole(),
    }),
  });

  if (!response.ok) {
    throw new Error(`Failed to save overall score checkpoint: ${response.statusText}`);
  }

  return response.json();
}

export async function fetchScoreHistory(type?: string): Promise<ScoreHistoryResponse> {
  const officeId = getOfficeId();
  const roleType = type ?? getUserRole();
  
  const url = new URL('https://smartbackend.whencefinancesystem.com/overall-score-checkpoint');
  url.searchParams.set('office_id', String(officeId));
  url.searchParams.set('type', roleType);

  const response = await fetch(url.toString());

  if (!response.ok) {
    throw new Error(`Failed to fetch score history: ${response.statusText}`);
  }

  return response.json();
}

export async function calculateAndSaveHeadlineScore(
  parameters: HeadlineParameter[],
  options?: { office_id?: number | string; user_level?: string; save_checkpoint?: boolean }
): Promise<CalculateHeadlineScoreResponse> {
  const response = await fetch('/api/calculate-headline-score', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      parameters,
      office_id: options?.office_id ?? getOfficeId(),
      user_level: options?.user_level ?? getUserRole(),
      save_checkpoint: options?.save_checkpoint ?? true,
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Failed to calculate headline score' }));
    throw new Error(error.error || `Failed to calculate headline score: ${response.statusText}`);
  }

  return response.json();
}
