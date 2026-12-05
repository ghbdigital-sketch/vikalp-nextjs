import 'server-only';
import { BetaAnalyticsDataClient } from '@google-analytics/data';
import { SCORES } from './benchmark';
import gameData from '@/content/game-data.json';
import compareData from '@/content/compare-data.json';

/**
 * Reads the tool events back from GA4 (Data API) for the admin "Tool funnels" panel.
 * Needs GA4_PROPERTY_ID + GA4_SERVICE_ACCOUNT_JSON, and the event parameters
 * registered as event-scoped custom dimensions (see analytics/README.md).
 */

export const ga4Configured = () => !!((process.env.GA4_PROPERTY_ID || '').trim() && (process.env.GA4_SERVICE_ACCOUNT_JSON || '').trim());

/** Non-secret diagnostic flags for the admin analytics page */
export function ga4Status() {
  const hasPropertyId = !!(process.env.GA4_PROPERTY_ID || '').trim();
  const raw = (process.env.GA4_SERVICE_ACCOUNT_JSON || '').trim();
  const hasServiceAccountJson = !!raw;
  let jsonValid = false;
  if (raw) {
    try {
      const decoded = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
      const parsed = JSON.parse(decoded);
      jsonValid = !!(parsed && typeof parsed.client_email === 'string' && typeof parsed.private_key === 'string');
    } catch {
      jsonValid = false;
    }
  }
  return { hasPropertyId, hasServiceAccountJson, jsonValid };
}

let client: BetaAnalyticsDataClient | null = null;
function getClient() {
  if (client) return client;
  let raw = (process.env.GA4_SERVICE_ACCOUNT_JSON || '').trim();
  if (!raw.startsWith('{')) raw = Buffer.from(raw, 'base64').toString('utf8');
  const c = JSON.parse(raw);
  client = new BetaAnalyticsDataClient({ credentials: { client_email: c.client_email, private_key: c.private_key } });
  return client;
}

type Filter = Record<string, string | string[]>;
type Row = { d: string[]; v: number };

const cd = (n: string) => (n === 'eventName' || n === 'yearMonth' ? n : 'customEvent:' + n);

async function report(start: string, end: string, dims: string[], where: Filter, limit = 1000): Promise<Row[]> {
  const expressions = Object.entries(where).map(([k, v]) => ({
    filter: Array.isArray(v)
      ? { fieldName: cd(k), inListFilter: { values: v } }
      : { fieldName: cd(k), stringFilter: { matchType: 'EXACT' as const, value: v } },
  }));
  const [res] = await getClient().runReport({
    property: 'properties/' + (process.env.GA4_PROPERTY_ID || '').trim(),
    dateRanges: [{ startDate: start, endDate: end }],
    dimensions: dims.map((name) => ({ name: cd(name) })),
    metrics: [{ name: 'eventCount' }],
    dimensionFilter: expressions.length === 1 ? expressions[0] : { andGroup: { expressions } },
    limit,
  });
  return (res.rows || []).map((r) => ({
    d: (r.dimensionValues || []).map((x) => x.value || ''),
    v: Number(r.metricValues?.[0]?.value || 0),
  }));
}

const sum = (rows: Row[], pred: (d: string[]) => boolean = () => true) => rows.filter((r) => pred(r.d)).reduce((a, r) => a + r.v, 0);
const group = (rows: Row[], idx: number) => {
  const m = new Map<string, number>();
  rows.forEach((r) => m.set(r.d[idx], (m.get(r.d[idx]) || 0) + r.v));
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};
const rate = (a: number, b: number) => (b ? a / b : null);

export type Step = { label: string; value: number };
export type ToolReport = {
  impressions: number; starts: number; completes: number;
  startRate: number | null; completionRate: number | null;
  steps: Step[]; dropOff: { from: string; to: string; lost: number; share: number } | null;
  actions: [string, number][];
};

function funnel(steps: Step[]) {
  let worst: ToolReport['dropOff'] = null;
  for (let k = 1; k < steps.length; k++) {
    const lost = steps[k - 1].value - steps[k].value;
    const share = steps[k - 1].value ? lost / steps[k - 1].value : 0;
    if (lost > 0 && (!worst || share > worst.share)) worst = { from: steps[k - 1].label, to: steps[k].label, lost, share };
  }
  return worst;
}

const methodName = new Map(compareData.methods.map((m: any) => [m.k, m.en.name as string]));
const cardText = new Map(gameData.cards.map((c: any, i: number) => [c.id as string, { no: i + 1, en: c.en as string, ans: c.ans as boolean }]));

export async function toolFunnels(start: string, end: string) {
  const EVENTS = ['tool_view', 'tool_start', 'method_select', 'card_answer', 'tool_complete', 'result_action'];
  const [base, cmpSelect, cmpStart, cmpPairs, actions, cards, gameScores, gameViews] = await Promise.all([
    report(start, end, ['eventName', 'tool_name'], { eventName: EVENTS }),
    report(start, end, ['method', 'slot'], { eventName: 'method_select', tool_name: 'compare_tool' }),
    report(start, end, ['filter'], { eventName: 'tool_start', tool_name: 'compare_tool' }),
    report(start, end, ['method_pair'], { eventName: 'tool_complete', tool_name: 'compare_tool' }),
    report(start, end, ['tool_name', 'action'], { eventName: 'result_action' }),
    report(start, end, ['card_no', 'card_id', 'is_correct'], { eventName: 'card_answer', tool_name: 'myth_game' }),
    report(start, end, ['score'], { eventName: 'tool_complete', tool_name: 'myth_game' }),
    report(start, end, ['placement'], { eventName: 'tool_view', tool_name: 'myth_game' }),
  ]);
  const n = (ev: string, tool: string) => sum(base, (d) => d[0] === ev && d[1] === tool);

  // ── comparison tool
  const cv = n('tool_view', 'compare_tool'), cs = n('tool_start', 'compare_tool'), cc = n('tool_complete', 'compare_tool');
  const slot1 = sum(cmpSelect, (d) => d[1] === '1'), slot2 = sum(cmpSelect, (d) => d[1] === '2');
  const cSteps: Step[] = [
    { label: 'Tool seen', value: cv }, { label: 'Started', value: cs },
    { label: 'Method 1 chosen', value: slot1 }, { label: 'Method 2 chosen', value: slot2 }, { label: 'Comparison shown', value: cc },
  ];
  const compare: ToolReport & { filters: [string, number][]; methods: [string, number][]; pairs: [string, number][] } = {
    impressions: cv, starts: cs, completes: cc, startRate: rate(cs, cv), completionRate: rate(cc, cs),
    steps: cSteps, dropOff: funnel(cSteps),
    actions: group(actions.filter((r) => r.d[0] === 'compare_tool').map((r) => ({ d: [r.d[1]], v: r.v })), 0),
    filters: group(cmpStart, 0),
    methods: group(cmpSelect, 0).map(([k, v]) => [methodName.get(k) || k, v]),
    pairs: group(cmpPairs, 0).slice(0, 10).map(([k, v]) => [k.split('_vs_').map((x) => methodName.get(x) || x).join(' + '), v]),
  };

  // ── myth game
  const gv = n('tool_view', 'myth_game'), gs = n('tool_start', 'myth_game'), gc = n('tool_complete', 'myth_game');
  const byCard = Array.from({ length: 12 }, (_, k) => sum(cards, (d) => d[0] === String(k + 1)));
  const gSteps: Step[] = [
    { label: 'Game seen', value: gv }, { label: 'Started', value: gs },
    ...byCard.map((v, k) => ({ label: 'Card ' + (k + 1), value: v })), { label: 'Result shown', value: gc },
  ];
  const myth = [...cardText.entries()].map(([id, c]) => {
    const total = sum(cards, (d) => d[1] === id), ok = sum(cards, (d) => d[1] === id && d[2] === 'true');
    return { id, no: c.no, text: c.en, isFact: c.ans, answers: total, correctRate: rate(ok, total) };
  });
  const spread = SCORES.map((s) => [String(s), sum(gameScores, (d) => d[0] === String(s))] as [string, number]);
  const game: ToolReport & { myth: typeof myth; spread: [string, number][]; placements: [string, number][] } = {
    impressions: gv, starts: gs, completes: gc, startRate: rate(gs, gv), completionRate: rate(gc, gs),
    steps: gSteps, dropOff: funnel(gSteps),
    actions: group(actions.filter((r) => r.d[0] === 'myth_game').map((r) => ({ d: [r.d[1]], v: r.v })), 0),
    myth, spread, placements: group(gameViews, 0),
  };
  return { compare, game };
}

/** Phase II SOW: users spending 30s+ / 60s+ on each page (visible time), vs page views */
export async function pageEngagement(start: string, end: string) {
  const [res] = await getClient().runReport({
    property: 'properties/' + (process.env.GA4_PROPERTY_ID || '').trim(),
    dateRanges: [{ startDate: start, endDate: end }],
    dimensions: [{ name: 'pagePath' }, { name: 'eventName' }],
    metrics: [{ name: 'totalUsers' }],
    dimensionFilter: { filter: { fieldName: 'eventName', inListFilter: { values: ['page_view', 'page_engaged_30s', 'page_engaged_60s'] } } },
    limit: 5000,
  });
  const m = new Map<string, { path: string; users: number; u30: number; u60: number }>();
  (res.rows || []).forEach((r) => {
    const path = r.dimensionValues?.[0]?.value || '', ev = r.dimensionValues?.[1]?.value, n = Number(r.metricValues?.[0]?.value || 0);
    const x = m.get(path) || { path, users: 0, u30: 0, u60: 0 };
    if (ev === 'page_view') x.users += n; else if (ev === 'page_engaged_30s') x.u30 += n; else x.u60 += n;
    m.set(path, x);
  });
  return [...m.values()].filter((x) => x.users > 0).sort((a, b) => b.users - a.users).slice(0, 60);
}

/** Correct-answer rate per myth card, month on month (last `months` months) */
export async function mythTrend(months = 6) {
  const now = new Date();
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1), 1));
  const rows = await report(from.toISOString().slice(0, 10), 'today', ['yearMonth', 'card_id', 'is_correct'], { eventName: 'card_answer', tool_name: 'myth_game' }, 5000);
  const ms = [...new Set(rows.map((r) => r.d[0]))].sort();
  const cardsOut = [...cardText.entries()].map(([id, c]) => ({
    id, no: c.no, text: c.en,
    byMonth: ms.map((m) => rate(sum(rows, (d) => d[0] === m && d[1] === id && d[2] === 'true'), sum(rows, (d) => d[0] === m && d[1] === id))),
  }));
  return { months: ms, cards: cardsOut };
}

/** Score spread of completed games, for the "better than X% of players" settings */
export async function scoreSpread(start: string, end: string) {
  const rows = await report(start, end, ['score'], { eventName: 'tool_complete', tool_name: 'myth_game' });
  return Object.fromEntries(SCORES.map((s) => [String(s), sum(rows, (d) => d[0] === String(s))]));
}

export function ga4Error(e: unknown) {
  const err = e as any;
  const extra: string[] = [];
  if (err?.details) extra.push(String(err.details));
  if (err?.note) extra.push(String(err.note));
  if (Array.isArray(err?.statusDetails) && err.statusDetails.length) {
    try { extra.push(JSON.stringify(err.statusDetails)); } catch {}
  }
  const msg = String(err?.message || e || '');
  const m = [msg, ...extra].filter(Boolean).join(' — ');
  if (/not a valid dimension|customEvent/.test(m))
    return 'GA4 does not recognise one of the tool parameters yet. Register the 14 custom dimensions listed in analytics/README.md (they take up to 24-48 h to appear). Details: ' + m;
  if (/PERMISSION_DENIED|permission/i.test(m))
    return 'The service account cannot read this GA4 property. Add its email as a Viewer under GA4 Admin → Property access management. Details: ' + m;
  return m || 'Unknown GA4 API error';
}

const REQUIRED_CUSTOM_DIMS = [
  'tool_name', 'placement', 'filter', 'method', 'slot',
  'method_pair', 'action', 'card_no', 'card_id', 'is_correct', 'score',
];

/** Checks which required event-scoped custom dimensions are missing on the GA4 property */
export async function missingCustomDimensions(): Promise<string[] | null> {
  try {
    const prop = (process.env.GA4_PROPERTY_ID || '').trim();
    const [meta] = await getClient().getMetadata({ name: `properties/${prop}/metadata` });
    const have = new Set((meta.dimensions || []).map((d) => d.apiName).filter(Boolean));
    return REQUIRED_CUSTOM_DIMS.filter((k) => !have.has('customEvent:' + k));
  } catch {
    return null;
  }
}
