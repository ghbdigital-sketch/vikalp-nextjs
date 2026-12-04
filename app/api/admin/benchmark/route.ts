import { NextResponse } from 'next/server';
import { readBenchmark, writeBenchmark, cleanBenchmark, publicView } from '@/lib/benchmark';
import { guard } from '@/lib/session';
import { logActivity } from '@/lib/cms/store';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const g = await guard(req); if (g instanceof Response) return g;
  const b = await readBenchmark();
  return NextResponse.json({ benchmark: b, preview: publicView(b) });
}

/** Save score spread entered by hand (or edited after a GA4 import) */
export async function POST(req: Request) {
  const g = await guard(req, 'publisher'); if (g instanceof Response) return g;
  const b = cleanBenchmark(await req.json().catch(() => ({})), 'manual');
  try {
    await writeBenchmark(b);
  } catch (e) {
    return NextResponse.json({ error: 'Could not write settings file. Check DATA_DIR is writable. ' + String(e) }, { status: 500 });
  }
  await logActivity(g.username, 'saved game benchmark (manual)', 'game benchmark');
  return NextResponse.json({ benchmark: b, preview: publicView(b) });
}
