import { NextResponse } from 'next/server';
import { guard } from '@/lib/session';
import { readDoc } from '@/lib/cms/store';
import { getGameData, type GameEdits } from '@/lib/cms/model';
import { runDocAction, validateGame, docState, fail } from '@/lib/cms/actions';
import base from '@/content/game-data.json';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const g = await guard(req); if (g instanceof Response) return g;
  return NextResponse.json({ base, live: getGameData('live'), state: docState(await readDoc<GameEdits>('game')) });
}

export async function POST(req: Request) {
  const g = await guard(req); if (g instanceof Response) return g;
  try {
    const d = await runDocAction<GameEdits>('game', g, await req.json(), validateGame, () => validateGame(base));
    return NextResponse.json({ state: docState(d) });
  } catch (e) { return fail(e); }
}
