import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

// ─── Types mirrored from the frontend (avoid cross-boundary imports) ──────────

interface ConsultantSnapshot {
  name: string;
  given_out: number;
  still_uncollected: number;
  total_uncollected: number;
  total_collected: number;
  pdua: number;
  target_met_current: number;
  office_name?: string;
  district_name?: string;
  province_name?: string;
}

export interface GuidanceBriefRequest {
  consultants: ConsultantSnapshot[];
  managerTier: 'branch' | 'district' | 'province' | 'institution';
  dateRange?: { startDate?: string; endDate?: string };
}
export interface GuidanceBriefResponse {
  headline: string;
  summary: string;
  keyRisks: string[];
  topActions: string[];
  portfolioHealth: 'critical' | 'poor' | 'fair' | 'good' | 'excellent';
  collectionAlert: string | null;
  bonusOpportunity: string | null;
  generatedAt: string;
  model: string;
}

// ─── Model fallback chain ─────────────────────────────────────────────────────
// Tried in order; the first one that responds successfully wins.
// Embedding-only models are excluded — they don't support generateContent.

const GEMINI_MODELS = [
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.8-flash',
  'gemini-4-hydrogen',
  // Legacy fallback kept last — broadly available
  'gemini-1.5-flash-latest',
];

// ─── System prompt — the AI agent's standing context ─────────────────────────

const SYSTEM_PROMPT = `Microfinance Guidance Context Manager. Analyse LC/BM/DM/PM performance and return concise, actionable JSON only.

RULES: LC target = K40k/month disbursement. From month 2+, previous-cycle outstanding must be <K5k or LC is below target even at K40k+. Bonuses (disbursement + collection both met): K50k→K1k, K80k→K3k, K120k→K4k. PDUA<40% = collection risk. High-performing LCs can absorb struggling portfolios temporarily. Branch revenue target = K420k/month (10.5 LCs × K40k). Expected monthly collection ≈K418,600 at 28.36% default rate. Manager remuneration tied to defaults, retention, development, and profitability.

OUTPUT (strict JSON, no markdown):
{"headline":"<≤15 words>","summary":"<2-3 sentences>","keyRisks":["..."],"topActions":["..."],"portfolioHealth":"critical|poor|fair|good|excellent","collectionAlert":"<1 sentence or null>","bonusOpportunity":"<1 sentence or null>"}
Use K-notation. No markdown inside string values.`;

// ─── Single-model attempt ─────────────────────────────────────────────────────

type ModelAttemptResult =
  | { ok: true;  brief: GuidanceBriefResponse; model: string }
  | { ok: false; model: string; reason: string };

async function tryModel(
  model: string,
  userPrompt: string,
  apiKey: string,
): Promise<ModelAttemptResult> {
  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const body = {
    system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: 0.3,
      maxOutputTokens: 512,
    },
  };

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    return { ok: false, model, reason: `fetch error — ${reason}` };
  }

  if (!res.ok) {
    // 404 = model not found/available; 429 = quota; 503 = unavailable — all retryable with next model
    const text = await res.text().catch(() => '');
    return { ok: false, model, reason: `HTTP ${res.status} — ${text.slice(0, 120)}` };
  }

  let json: any;
  try {
    json = await res.json();
  } catch {
    return { ok: false, model, reason: 'non-JSON response body' };
  }

  const raw: string = json?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  if (!raw) {
    return { ok: false, model, reason: 'empty candidates text' };
  }

  try {
    const parsed = JSON.parse(raw) as Partial<GuidanceBriefResponse>;
    return { ok: true, brief: sanitiseBrief(parsed, model), model };
  } catch {
    return { ok: false, model, reason: 'returned non-JSON text' };
  }
}

// ─── Main Gemini call with model fallback chain ───────────────────────────────

async function callGemini(userPrompt: string): Promise<GuidanceBriefResponse> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return buildStubResponse('no-key');

  const failures: string[] = [];

  for (const model of GEMINI_MODELS) {
    const result = await tryModel(model, userPrompt, apiKey);

    if (result.ok) {
      if (failures.length > 0) {
        console.info(
          `[guidance-brief] Succeeded with model "${model}" after ${failures.length} failure(s): ` +
          failures.join(' | '),
        );
      }
      return result.brief;
    }

    console.warn(`[guidance-brief] Model "${model}" failed: ${result.reason}`);
    failures.push(`${model}: ${result.reason}`);
  }

  // Every model in the chain failed
  console.error('[guidance-brief] All models exhausted:', failures);
  return buildStubResponse('all-models-failed');
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function sanitiseBrief(raw: Partial<GuidanceBriefResponse>, model: string): GuidanceBriefResponse {
  const validHealth = ['critical', 'poor', 'fair', 'good', 'excellent'];
  return {
    headline:  typeof raw.headline === 'string' ? raw.headline : 'Portfolio analysis complete.',
    summary:   typeof raw.summary  === 'string' ? raw.summary  : 'Review consultant performance data for details.',
    keyRisks:  Array.isArray(raw.keyRisks)  ? raw.keyRisks.slice(0, 5).map(String)  : [],
    topActions: Array.isArray(raw.topActions) ? raw.topActions.slice(0, 5).map(String) : [],
    portfolioHealth: validHealth.includes(raw.portfolioHealth ?? '')
      ? (raw.portfolioHealth as GuidanceBriefResponse['portfolioHealth'])
      : 'fair',
    collectionAlert:  raw.collectionAlert  ?? null,
    bonusOpportunity: raw.bonusOpportunity ?? null,
    generatedAt: new Date().toISOString(),
    model,
  };
}

function buildStubResponse(reason: 'no-key' | 'all-models-failed'): GuidanceBriefResponse {
  const isNoKey = reason === 'no-key';
  return {
    headline: isNoKey
      ? 'AI briefing unavailable — Gemini API key not configured.'
      : 'AI briefing temporarily unavailable — all models failed to respond.',
    summary: isNoKey
      ? 'Configure GEMINI_API_KEY in your environment variables to enable AI-powered guidance briefs. Performance data is still available in the cards below.'
      : 'All Gemini models in the fallback chain were unavailable or returned errors. The system will retry on the next refresh. Performance data is still available in the cards below.',
    keyRisks: [],
    topActions: isNoKey
      ? ['Add GEMINI_API_KEY to .env.local to activate AI briefings.']
      : ['Retry in a few minutes — Gemini model availability may be transient.'],
    portfolioHealth: 'fair',
    collectionAlert: null,
    bonusOpportunity: null,
    generatedAt: new Date().toISOString(),
    model: 'stub',
  };
}

// ─── Rollup helpers ───────────────────────────────────────────────────────────

interface OrgRollup {
  name: string;
  lcCount: number;
  totalDisbursed: number;
  totalUncollected: number;
  belowTarget: number;
  collectionBlocked: number;
  avgPdua: number;
}

function rollupBy(
  consultants: ConsultantSnapshot[],
  keyFn: (c: ConsultantSnapshot) => string | undefined,
): OrgRollup[] {
  const map = new Map<string, ConsultantSnapshot[]>();
  for (const c of consultants) {
    const key = keyFn(c) ?? 'Unknown';
    const bucket = map.get(key) ?? [];
    bucket.push(c);
    map.set(key, bucket);
  }

  return Array.from(map.entries())
    .map(([name, lcs]) => ({
      name,
      lcCount:           lcs.length,
      totalDisbursed:    lcs.reduce((s, c) => s + c.given_out, 0),
      totalUncollected:  lcs.reduce((s, c) => s + c.still_uncollected, 0),
      belowTarget:       lcs.filter((c) => c.given_out < 40_000 || c.still_uncollected >= 5_000).length,
      collectionBlocked: lcs.filter((c) => c.still_uncollected >= 5_000).length,
      avgPdua:           lcs.length > 0
        ? Math.round(lcs.reduce((s, c) => s + c.pdua, 0) / lcs.length * 100)
        : 0,
    }))
    .sort((a, b) => b.belowTarget - a.belowTarget);
}

function buildUserPrompt(req: GuidanceBriefRequest): string {
  const { consultants, managerTier, dateRange } = req;

  // ── Portfolio-wide totals ─────────────────────────────────────────────────
  const total             = consultants.length;
  const belowTarget       = consultants.filter((c) => c.given_out < 40_000 || c.still_uncollected >= 5_000).length;
  const collectionBlocked = consultants.filter((c) => c.still_uncollected >= 5_000).length;
  const belowDisbursement = consultants.filter((c) => c.given_out < 40_000).length;
  const lowPdua           = consultants.filter((c) => c.pdua > 0 && c.pdua < 0.4).length;
  const totalDisbursed    = consultants.reduce((s, c) => s + c.given_out, 0);
  const totalOutstanding  = consultants.reduce((s, c) => s + c.still_uncollected, 0);

  // ── Org-level rollups (district / province tiers) ─────────────────────────
  const districtRollups = rollupBy(consultants, (c) => c.district_name);
  const provinceRollups = rollupBy(consultants, (c) => c.province_name);

  // ── Top problem LCs ───────────────────────────────────────────────────────
  const topProblems = consultants
    .filter((c) => c.given_out < 40_000 || c.still_uncollected >= 5_000)
    .sort((a, b) => b.still_uncollected - a.still_uncollected)
    .slice(0, 6)
    .map((c) => ({
      name:    c.name,
      office:  c.office_name   ?? 'Unknown',
      district: c.district_name ?? 'Unknown',
      given_out:         c.given_out,
      still_uncollected: c.still_uncollected,
      pdua_pct:          Math.round(c.pdua * 100),
      target_met:        c.target_met_current === 1,
    }));

  // ── Near-bonus LCs ────────────────────────────────────────────────────────
  const nearBonus = consultants
    .filter((c) => c.still_uncollected < 5_000 && c.given_out >= 40_000 && c.given_out < 120_000)
    .map((c) => {
      const next = c.given_out < 50_000 ? 50_000 : c.given_out < 80_000 ? 80_000 : 120_000;
      return { name: c.name, office: c.office_name ?? 'Unknown', given_out: c.given_out, shortfall: next - c.given_out };
    })
    .sort((a, b) => a.shortfall - b.shortfall)
    .slice(0, 4);

  // ── Build prompt sections based on manager tier ───────────────────────────
  const orgSection = (() => {
    if (managerTier === 'branch') return '';

    if (managerTier === 'district') {
      return `\nOffice rollup (district view):\n${JSON.stringify(
        districtRollups.slice(0, 6).map((r) => ({
          office: r.name, lcs: r.lcCount,
          disbursed: r.totalDisbursed, uncollected: r.totalUncollected,
          below_target: r.belowTarget, avg_pdua_pct: r.avgPdua,
        })), null, 2)}`;
    }

    if (managerTier === 'province') {
      return `\nDistrict rollup (province view):\n${JSON.stringify(
        districtRollups.slice(0, 8).map((r) => ({
          district: r.name, lcs: r.lcCount,
          disbursed: r.totalDisbursed, uncollected: r.totalUncollected,
          below_target: r.belowTarget, collection_blocked: r.collectionBlocked, avg_pdua_pct: r.avgPdua,
        })), null, 2)}`;
    }

    // institution
    return `\nProvince rollup:\n${JSON.stringify(
      provinceRollups.map((r) => ({
        province: r.name, lcs: r.lcCount,
        disbursed: r.totalDisbursed, uncollected: r.totalUncollected,
        below_target: r.belowTarget, collection_blocked: r.collectionBlocked, avg_pdua_pct: r.avgPdua,
      })), null, 2)}\n\nDistrict rollup (top 8 worst):\n${JSON.stringify(
      districtRollups.slice(0, 8).map((r) => ({
        district: r.name, lcs: r.lcCount,
        disbursed: r.totalDisbursed, uncollected: r.totalUncollected,
        below_target: r.belowTarget, avg_pdua_pct: r.avgPdua,
      })), null, 2)}`;
  })();

  return `\
Tier: ${managerTier} | Cycle: ${dateRange?.startDate ?? '?'} – ${dateRange?.endDate ?? '?'}
LCs in scope: ${total} | Below target: ${belowTarget} | Collection blocked: ${collectionBlocked} | Below K40k: ${belowDisbursement} | Low PDUA: ${lowPdua}
Total disbursed: K${totalDisbursed.toLocaleString()} | Total outstanding: K${totalOutstanding.toLocaleString()}
Branch revenue target: K420,000/month (10.5 LCs × K40k). Expected collection: ~K418,600 at 28.36% default rate.
${orgSection}
Top problem LCs:
${JSON.stringify(topProblems, null, 2)}

Near-bonus LCs:
${JSON.stringify(nearBonus, null, 2)}

Respond with the JSON brief.`;
}

// ─── Route handler ────────────────────────────────────────────────────────────

export async function POST(req: NextRequest): Promise<NextResponse> {
  let body: GuidanceBriefRequest;

  try {
    body = (await req.json()) as GuidanceBriefRequest;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!Array.isArray(body?.consultants)) {
    return NextResponse.json({ error: '`consultants` array is required' }, { status: 400 });
  }

  const userPrompt = buildUserPrompt(body);
  const brief = await callGemini(userPrompt);
  return NextResponse.json(brief);
}
