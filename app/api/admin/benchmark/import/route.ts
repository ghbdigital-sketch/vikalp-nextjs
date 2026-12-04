import { NextResponse } from 'next/server';
import { readBenchmark, writeBenchmark, cleanBenchmark, publicView } from '@/lib/benchmark';
import { ga4Configured, scoreSpread, ga4Error } from '@/lib/ga4';
import { guard } from '@/lib/session';
import { logActivity } from '@/lib/cms/store';

export const dynamic = 'force-dynamic';
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Monthly step: pull the score spread of completed games from GA4 into the settings file */
export async function POST(req: Request) {
  const g = await guard(req, 'publisher'); if (g instanceof Response) return g;
  if (!ga4Configured()) return NextResponse.json({ error: 'GA4 is not connected (GA4_PROPERTY_ID / GA4_SERVICE_ACCOUNT_JSON).' }, { status: 400 });
  const { start, end } = await req.json().catch(() => ({}));
  if (!DATE.test(start || '') || !DATE.test(end || '') || start > end)
    return NextResponse.json({ error: 'Give a start and end date (YYYY-MM-DD).' }, { status: 400 });
  try {
    const scores = await scoreSpread(start, end);
    const cur = await readBenchmark();
    const b = cleanBenchmark({ minGames: cur.minGames, scores, period: `${start} to ${end}` }, 'ga4');
    await writeBenchmark(b);
    await logActivity(g.username, 'imported game benchmark from GA4', 'game benchmark', `${start} to ${end}`);
    return NextResponse.json({ benchmark: b, preview: publicView(b) });
  } catch (e) {
    return NextResponse.json({ error: ga4Error(e) }, { status: 502 });
  }
}
