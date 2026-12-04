import 'server-only';
import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * "Better than X% of players" on the myth-game result screen.
 * GA4 cannot return this live, so each month the score spread is exported from GA4
 * (button in /admin/benchmark) into this settings file. The game reads it through
 * /api/game-benchmark: no redeploy needed. The line stays hidden until `minGames`
 * games have been completed.
 */

/** 12 cards -> the only possible scores */
export const SCORES = Array.from({ length: 13 }, (_, k) => Math.round((k / 12) * 100));

export type Benchmark = {
  minGames: number;
  scores: Record<string, number>; // score -> completed games
  source: 'default' | 'manual' | 'ga4';
  period?: string;
  updatedAt?: string;
};

const DEFAULT: Benchmark = {
  minGames: 500,
  scores: Object.fromEntries(SCORES.map((s) => [String(s), 0])),
  source: 'default',
};

const dataDir = () => path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'storage'));
const file = () => path.join(dataDir(), 'game-benchmark.json');

export async function readBenchmark(): Promise<Benchmark> {
  try {
    const b = JSON.parse(await fs.readFile(file(), 'utf8'));
    return { ...DEFAULT, ...b, scores: { ...DEFAULT.scores, ...b.scores } };
  } catch {
    return DEFAULT;
  }
}

export function cleanBenchmark(input: any, source: Benchmark['source']): Benchmark {
  const minGames = Math.max(1, Math.min(1e7, Math.round(Number(input?.minGames) || 500)));
  const scores: Record<string, number> = {};
  for (const s of SCORES) {
    const n = Math.round(Number(input?.scores?.[String(s)]) || 0);
    scores[String(s)] = Math.max(0, Math.min(1e9, n));
  }
  return { minGames, scores, source, period: typeof input?.period === 'string' ? input.period.slice(0, 60) : undefined, updatedAt: new Date().toISOString() };
}

export async function writeBenchmark(b: Benchmark) {
  await fs.mkdir(dataDir(), { recursive: true });
  const tmp = file() + '.tmp';
  await fs.writeFile(tmp, JSON.stringify(b, null, 2));
  await fs.rename(tmp, file());
}

/** What the game needs: whether to show the line, and X for each possible score */
export function publicView(b: Benchmark) {
  const total = SCORES.reduce((a, s) => a + (b.scores[String(s)] || 0), 0);
  const pct: Record<string, number> = {};
  let below = 0;
  for (const s of SCORES) {
    pct[String(s)] = total ? Math.round((below / total) * 100) : 0;
    below += b.scores[String(s)] || 0;
  }
  return { show: total >= b.minGames, total, pct };
}
