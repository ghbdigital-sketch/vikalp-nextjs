import { NextResponse } from 'next/server';
import { readBenchmark, publicView } from '@/lib/benchmark';

export const dynamic = 'force-dynamic';

/** Public, read-only: what the myth game needs for "better than X% of players" */
export async function GET() {
  const v = publicView(await readBenchmark());
  return NextResponse.json(v.show ? { show: true, pct: v.pct } : { show: false, pct: {} }, {
    headers: { 'Cache-Control': 'public, max-age=300, stale-while-revalidate=3600' },
  });
}
