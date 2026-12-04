import { NextResponse } from 'next/server';
import { guard } from '@/lib/session';
import { readDoc } from '@/lib/cms/store';
import { getCompareData, type CompareEdits } from '@/lib/cms/model';
import { runDocAction, validateCompare, docState, fail } from '@/lib/cms/actions';
import base from '@/content/compare-data.json';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const g = await guard(req); if (g instanceof Response) return g;
  return NextResponse.json({ base, live: getCompareData('live'), state: docState(await readDoc<CompareEdits>('compare')) });
}

export async function POST(req: Request) {
  const g = await guard(req); if (g instanceof Response) return g;
  try {
    const d = await runDocAction<CompareEdits>('compare', g, await req.json(), validateCompare, () => validateCompare(base));
    return NextResponse.json({ state: docState(d) });
  } catch (e) { return fail(e); }
}
