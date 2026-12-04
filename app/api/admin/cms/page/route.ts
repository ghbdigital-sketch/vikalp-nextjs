import { NextResponse } from 'next/server';
import { guard } from '@/lib/session';
import { readDoc } from '@/lib/cms/store';
import { describePage, emptyPageEdits, type PageEdits } from '@/lib/cms/model';
import { runDocAction, validatePageEdits, docState, fail } from '@/lib/cms/actions';
import { PAGES } from '@/lib/content';

export const dynamic = 'force-dynamic';
const page = (key: string | null) => PAGES.find((p) => p.key === key);

export async function GET(req: Request) {
  const g = await guard(req); if (g instanceof Response) return g;
  const p = page(new URL(req.url).searchParams.get('key'));
  if (!p) return NextResponse.json({ error: 'Unknown page' }, { status: 404 });
  const d = await readDoc<PageEdits>('page:' + p.key);
  return NextResponse.json({ page: { key: p.key, route: p.route, title: p.title, description: p.description, tool: p.tool }, ...describePage(p.key), state: docState(d) });
}

export async function POST(req: Request) {
  const g = await guard(req); if (g instanceof Response) return g;
  try {
    const body = await req.json();
    const p = page(body.key);
    if (!p) return NextResponse.json({ error: 'Unknown page' }, { status: 404 });
    const d = await runDocAction<PageEdits>('page:' + p.key, g, body, (x) => validatePageEdits(p.key, x), emptyPageEdits);
    return NextResponse.json({ state: docState(d) });
  } catch (e) { return fail(e); }
}
