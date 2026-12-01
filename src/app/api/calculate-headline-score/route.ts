import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

interface HeadlineParameter {
  name: string;
  userLevelAvg: string | number;
  institutionalAvg?: string | number;
  target?: string | number;
}

interface CalculateHeadlineScoreRequest {
  office_id?: number | string;
  user_level?: 'institution' | 'province' | 'district' | 'branch' | 'consultant';
  parameters: HeadlineParameter[];
  save_checkpoint?: boolean;
}

interface CalculateHeadlineScoreResponse {
  success: boolean;
  overallScore: number;
  institutionalAvg: number;
  headlineScores: Record<string, number>;
  checkpointSaved?: boolean;
  checkpointResponse?: any;
  message?: string;
}

function parseScore(value: string | number | undefined): number | null {
  if (value === undefined || value === '--' || value === '') return null;
  const num = typeof value === 'string' ? parseFloat(value.replace('%', '')) : value;
  return isNaN(num) ? null : Math.min(100, Math.max(0, num));
}

function calculateSimpleAverage(values: number[]): number | null {
  const valid = values.filter(v => v !== null && !isNaN(v));
  if (valid.length === 0) return null;
  return valid.reduce((sum, v) => sum + v, 0) / valid.length;
}

function calculateHeadlineAverage(parameters: HeadlineParameter[], field: 'userLevelAvg' | 'institutionalAvg'): number {
  const values = parameters.map(param => parseScore(param[field])).filter((v): v is number => v !== null);
  const avg = calculateSimpleAverage(values);
  return avg !== null ? Number(avg.toFixed(2)) : 0;
}

export async function POST(request: Request) {
  try {
    const body: CalculateHeadlineScoreRequest = await request.json();
    const { office_id, user_level, parameters, save_checkpoint } = body;

    if (!parameters || !Array.isArray(parameters) || parameters.length === 0) {
      return NextResponse.json({ error: 'Parameters array is required' }, { status: 400 });
    }

    const overallScore = calculateHeadlineAverage(parameters, 'userLevelAvg');
    const institutionalAvg = calculateHeadlineAverage(parameters, 'institutionalAvg');

    const headlineScores: Record<string, number> = {};
    parameters.forEach(param => {
      const score = parseScore(param.userLevelAvg);
      if (score !== null) {
        headlineScores[param.name] = score;
      }
    });

    let checkpointSaved = false;
    let checkpointResponse: any = null;

    if (save_checkpoint && office_id) {
      try {
        const type = user_level || 'branch';
        const checkpointRes = await fetch('https://smartbackend.whencefinancesystem.com/overall-score-checkpoint', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            office_id: Number(office_id),
            score: overallScore,
            type,
          }),
        });

        if (checkpointRes.ok) {
          checkpointResponse = await checkpointRes.json();
          checkpointSaved = true;
        } else {
          console.warn('[CalculateHeadlineScore] Checkpoint save failed:', checkpointRes.statusText);
        }
      } catch (checkpointError) {
        console.warn('[CalculateHeadlineScore] Checkpoint save error:', checkpointError);
      }
    }

    return NextResponse.json({
      success: true,
      overallScore,
      institutionalAvg,
      headlineScores,
      checkpointSaved,
      checkpointResponse,
      message: `Calculated overall score: ${overallScore}% (Institutional avg: ${institutionalAvg}%)`
    } as CalculateHeadlineScoreResponse);

  } catch (error) {
    console.error('[CalculateHeadlineScore] Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    endpoint: '/api/calculate-headline-score',
    method: 'POST',
    description: 'Calculates headline scores from six parameter categories. Accepts office_id, user_level, parameters array, and save_checkpoint flag. No authentication required.',
    expectedBody: {
      office_id: 'number (optional)',
      user_level: '"institution" | "province" | "district" | "branch" | "consultant" (optional)',
      parameters: [
        { name: 'Branch Structure & Staffing', userLevelAvg: '85%', institutionalAvg: '90%' },
        { name: 'Loan Consultant Performance', userLevelAvg: '78%', institutionalAvg: '85%' },
        { name: 'Loan Products & Interest Rates', userLevelAvg: '92%', institutionalAvg: '88%' },
        { name: 'Risk Management & Defaults', userLevelAvg: '75%', institutionalAvg: '82%' },
        { name: 'Revenue & Performance', userLevelAvg: '88%', institutionalAvg: '90%' },
        { name: 'Cash & Liquidity Management', userLevelAvg: '80%', institutionalAvg: '85%' }
      ],
      save_checkpoint: 'boolean (optional, defaults to false)'
    },
    sixHeadlineCategories: [
      'Branch Structure & Staffing',
      'Loan Consultant Performance',
      'Loan Products & Interest Rates',
      'Risk Management & Defaults',
      'Revenue & Performance',
      'Cash & Liquidity Management'
    ]
  });
}