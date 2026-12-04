import 'server-only';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';

/**
 * File-based content store (no database). One JSON file per document in DATA_DIR/cms:
 *   { published, draft, history[], publishedAt, publishedBy, draftAt, draftBy }
 * Document IDs: "page:<key>", "post:<slug>", "game", "compare".
 * Writes are atomic (temp file + rename) and serialised in-process.
 */

export type Doc<T> = {
  published: T | null;
  draft: T | null;
  history: { at: string; by: string; data: T | null; note?: string }[];
  publishedAt?: string;
  publishedBy?: string;
  draftAt?: string;
  draftBy?: string;
};

export const dataDir = () => path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'storage'));
const cmsDir = () => path.join(dataDir(), 'cms');
const HISTORY_MAX = 30;

const safe = (id: string) => {
  if (!/^(page|post):[a-z0-9_-]{1,120}$|^(game|compare)$/.test(id)) throw new Error('Bad document id: ' + id);
  return id.replace(':', '__');
};
const fileOf = (id: string) => path.join(cmsDir(), safe(id) + '.json');

const EMPTY = <T>(): Doc<T> => ({ published: null, draft: null, history: [] });

/** synchronous read: used while rendering pages */
export function readDocSync<T>(id: string): Doc<T> {
  try {
    return { ...EMPTY<T>(), ...JSON.parse(fs.readFileSync(fileOf(id), 'utf8')) };
  } catch {
    return EMPTY<T>();
  }
}

export async function readDoc<T>(id: string): Promise<Doc<T>> {
  return readDocSync<T>(id);
}

let chain: Promise<unknown> = Promise.resolve();
/** serialise read-modify-write cycles so two editors saving at once never lose data */
export function mutate<T>(id: string, fn: (d: Doc<T>) => Doc<T> | void): Promise<Doc<T>> {
  const run = chain.then(async () => {
    const d = readDocSync<T>(id);
    const out = (fn(d) || d) as Doc<T>;
    await fsp.mkdir(cmsDir(), { recursive: true });
    const tmp = fileOf(id) + '.' + process.pid + '.tmp';
    await fsp.writeFile(tmp, JSON.stringify(out));
    await fsp.rename(tmp, fileOf(id));
    return out;
  });
  chain = run.catch(() => {});
  return run;
}

export function pushHistory<T>(d: Doc<T>, by: string, note?: string) {
  d.history.unshift({ at: new Date().toISOString(), by, data: d.published, note });
  d.history = d.history.slice(0, HISTORY_MAX);
}

export async function deleteDoc(id: string) {
  await fsp.rm(fileOf(id), { force: true });
}

/** all post slugs that exist in the store (published or draft) */
export function listPostIdsSync(): string[] {
  try {
    return fs.readdirSync(cmsDir()).filter((f) => f.startsWith('post__') && f.endsWith('.json')).map((f) => f.slice(6, -5));
  } catch {
    return [];
  }
}

/** last modified time of a document, used to key render caches */
export function docVersion(id: string): number {
  try { return fs.statSync(fileOf(id)).mtimeMs; } catch { return 0; }
}

// ── activity log (append-only JSON lines) ───────────────────────────────────
export async function logActivity(user: string, action: string, target: string, detail?: string) {
  await fsp.mkdir(cmsDir(), { recursive: true });
  const line = JSON.stringify({ at: new Date().toISOString(), user, action, target, detail }) + '\n';
  await fsp.appendFile(path.join(cmsDir(), 'activity.log'), line);
}

export async function readActivity(limit = 300) {
  try {
    const t = await fsp.readFile(path.join(cmsDir(), 'activity.log'), 'utf8');
    return t.trim().split('\n').filter(Boolean).slice(-limit).reverse().map((l) => JSON.parse(l));
  } catch {
    return [];
  }
}
