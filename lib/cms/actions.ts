import 'server-only';
import crypto from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { readDoc, mutate, pushHistory, deleteDoc, logActivity, type Doc } from './store';
import { sanitizeHtml, sanitizeText, safeHref, bi } from './sanitize';
import {
  describePage, emptyPageEdits, CATEGORIES, RESERVED_POST_SLUGS,
  type PageEdits, type Post, type GameEdits, type CompareEdits,
} from './model';
import { PAGES } from '../content';
import { localize } from '../site';
import { can, type CurrentUser } from '../session';
import gameBase from '@/content/game-data.json';
import compareBase from '@/content/compare-data.json';

export class Invalid extends Error {}

// ─────────────────────────────── validation ───────────────────────────────

export function validatePageEdits(key: string, input: any): PageEdits {
  const d = describePage(key);
  const out = emptyPageEdits();
  const blocks = new Map(d.blocks.map((b) => [b.k, b]));
  for (const [k, v] of Object.entries<any>(input?.blocks || {})) {
    const b = blocks.get(k);
    if (!b) continue;
    const x: any = {};
    for (const lang of ['hi', 'en'] as const) {
      if (typeof v?.[lang] !== 'string') continue;
      const clean = sanitizeHtml(v[lang], 'inline');
      if (!clean.replace(/<[^>]+>/g, '').trim()) throw new Invalid(`A text block in "${b.section}" is empty (${lang === 'hi' ? 'Hindi' : 'English'}). Every block needs text in both languages.`);
      if (clean !== sanitizeHtml(b[lang], 'inline')) x[lang] = clean;
    }
    if (Object.keys(x).length) out.blocks[k] = x;
  }
  const links = new Map(d.links.map((l) => [l.l, l]));
  for (const [l, href] of Object.entries<any>(input?.links || {})) {
    if (!links.has(l)) continue;
    const h = safeHref(String(href));
    if (!h || !/^https?:\/\//.test(h)) throw new Invalid('Video and external links must start with https://');
    if (h !== links.get(l)!.href) out.links[l] = h;
  }
  const t = bi(input?.meta?.title, 120), ds = bi(input?.meta?.description, 320);
  if (t.hi || t.en) out.meta.title = t;
  if (ds.hi || ds.en) out.meta.description = ds;
  const items = new Set(d.items.map((i) => i.q));
  const faqs = new Set(d.items.filter((i) => i.kind === 'faq').map((i) => i.q));
  out.hidden = [...new Set<string>((input?.hidden || []).filter((q: string) => items.has(q)))];
  out.faqAdded = (input?.faqAdded || []).slice(0, 100).map((f: any) => {
    if (!faqs.has(f?.after)) throw new Invalid('A new question is attached to a question that no longer exists.');
    const q = bi(f.q, 300);
    const a = { hi: sanitizeHtml(f?.a?.hi || '', 'inline', 4000), en: sanitizeHtml(f?.a?.en || '', 'inline', 4000) };
    if (!q.hi || !q.en || !a.hi || !a.en) throw new Invalid('Each new question needs the question and the answer in both Hindi and English.');
    return { id: /^[a-z0-9]{4,12}$/.test(f.id) ? f.id : crypto.randomBytes(4).toString('hex'), after: f.after, q, a };
  });
  return out;
}

export function validatePost(input: any, slug: string): Post {
  const rich = (v: any) => ({ hi: sanitizeHtml(v?.hi || '', 'rich', 30000), en: sanitizeHtml(v?.en || '', 'rich', 30000) });
  const inline = (v: any) => ({ hi: sanitizeHtml(v?.hi || '', 'inline', 3000), en: sanitizeHtml(v?.en || '', 'inline', 3000) });
  const p: Post = {
    slug,
    category: CATEGORIES.some((c) => c.k === input?.category) ? input.category : 'm',
    title: bi(input?.title, 160),
    metaTitle: bi(input?.metaTitle, 120),
    metaDescription: bi(input?.metaDescription, 320),
    shortAnswer: inline(input?.shortAnswer),
    sections: (input?.sections || []).slice(0, 30).map((s: any) => ({ heading: bi(s?.heading, 160), body: rich(s?.body) })),
    faqs: (input?.faqs || []).slice(0, 20).map((f: any) => ({ q: bi(f?.q, 300), a: inline(f?.a) })),
    next: (input?.next || []).slice(0, 6).map((n: any) => ({ label: bi(n?.label, 120), href: safeHref(n?.href) || '' })).filter((n: any) => n.href),
    reviewer: bi(input?.reviewer, 120),
    image: typeof input?.image === 'string' && /^\/media\/[a-f0-9]{24}\.(jpg|png|webp)$/.test(input.image) ? input.image : undefined,
    date: /^\d{4}-\d{2}-\d{2}$/.test(input?.date || '') ? input.date : new Date().toISOString().slice(0, 10),
  };
  if (!p.title.hi || !p.title.en) throw new Invalid('The article needs a title in Hindi and in English.');
  return p;
}

export function checkPublishablePost(p: Post) {
  const miss: string[] = [];
  if (!p.shortAnswer.hi || !p.shortAnswer.en) miss.push('short answer (both languages)');
  if (!p.sections.length || p.sections.some((s) => !s.heading.hi || !s.heading.en || !s.body.hi || !s.body.en)) miss.push('every section needs a heading and text in both languages');
  if (p.faqs.some((f) => !f.q.hi || !f.q.en || !f.a.hi || !f.a.en)) miss.push('every related question needs question and answer in both languages');
  if (miss.length) throw new Invalid('Not ready to publish: ' + miss.join('; ') + '.');
}

export function validateGame(input: any): GameEdits {
  const base = gameBase as any;
  const cards = input?.cards;
  if (!Array.isArray(cards) || cards.length !== base.cards.length) throw new Invalid(`The game needs exactly ${base.cards.length} cards.`);
  const ids = new Set<string>();
  const out: GameEdits = {
    intro: bi(input?.intro, 300),
    cards: cards.map((c: any, i: number) => {
      const id = String(c?.id || '').trim();
      if (!/^[a-z0-9_]{3,40}$/.test(id)) throw new Invalid(`Card ${i + 1}: the card ID must be 3–40 lowercase letters, numbers or underscores.`);
      if (ids.has(id)) throw new Invalid(`Card ${i + 1}: card ID "${id}" is used twice.`);
      ids.add(id);
      const x = { id, hi: sanitizeText(c.hi, 300), en: sanitizeText(c.en, 300), ans: c.ans === true, whi: sanitizeText(c.whi, 600), wen: sanitizeText(c.wen, 600) };
      if (!x.hi || !x.en || !x.whi || !x.wen) throw new Invalid(`Card ${i + 1}: statement and explanation are needed in both languages.`);
      return x;
    }),
    bands: (input?.bands || []).slice(0, base.bands.length).map((b: any) => ({ bhi: sanitizeText(b?.bhi, 60), ben: sanitizeText(b?.ben, 60), mhi: sanitizeText(b?.mhi, 300), men: sanitizeText(b?.men, 300) })),
  };
  if (!out.intro.hi || !out.intro.en) throw new Invalid('The game introduction is needed in both languages.');
  return out;
}

export function validateCompare(input: any): CompareEdits {
  const base = compareBase as any;
  const field = (bv: any, v: any) => Array.isArray(bv)
    ? (Array.isArray(v) ? v : String(v ?? '').split('\n')).map((x: any) => sanitizeText(x, 300)).filter(Boolean)
    : sanitizeText(v, 600);
  const methods = base.methods.map((m: any) => {
    const x = (input?.methods || []).find((y: any) => y?.k === m.k) || m;
    const side = (lang: 'hi' | 'en') => Object.fromEntries(Object.keys(m[lang]).map((f) => [f, field(m[lang][f], x?.[lang]?.[f])]));
    const o = { k: m.k, hi: side('hi'), en: side('en') };
    for (const lang of ['hi', 'en'] as const) if (!o[lang].name) throw new Invalid(`Every method needs a name in ${lang === 'hi' ? 'Hindi' : 'English'}.`);
    return o;
  });
  const filters = base.filters.map((f: any) => {
    const x = (input?.filters || []).find((y: any) => y?.k === f.k) || f;
    return { k: f.k, hi: sanitizeText(x.hi, 80) || f.hi, en: sanitizeText(x.en, 80) || f.en, dhi: sanitizeText(x.dhi, 200), den: sanitizeText(x.den, 200) };
  });
  const rows = base.rows.map((r: any) => {
    const x = (input?.rows || []).find((y: any) => y?.k === r.k) || r;
    return { k: r.k, hi: sanitizeText(x.hi, 120) || r.hi, en: sanitizeText(x.en, 120) || r.en };
  });
  return { methods, filters, rows };
}

// ─────────────────────────────── revalidation ───────────────────────────────

const both = (route: string) => { revalidatePath(route); revalidatePath(localize(route, 'en')); };

export function refresh(id: string) {
  if (id.startsWith('page:')) {
    const p = PAGES.find((x) => x.key === id.slice(5));
    if (p) both(p.route);
  } else if (id.startsWith('post:')) {
    both('/blog/' + id.slice(5)); both('/blog'); revalidatePath('/sitemap.xml');
  } else if (id === 'game') both('/sach-ya-suni-sunayi');
  else if (id === 'compare') both('/saadhan-tulna');
}

export function docLabel(id: string) {
  if (id.startsWith('page:')) { const p = PAGES.find((x) => x.key === id.slice(5)); return p ? `${p.title.en.replace(/\s*\|\s*Vikalp$/, '')} (${p.route})` : id; }
  if (id.startsWith('post:')) return 'Article /blog/' + id.slice(5);
  return id === 'game' ? 'Myth game cards' : id === 'compare' ? 'Comparison tool' : id;
}

// ─────────────────────────────── generic actions ───────────────────────────────

export type ActionBody = { action: string; data?: unknown; index?: number; note?: string };

/**
 * saveDraft (editor) · publish (publisher; saves `data` first if sent) · discard (editor)
 * revert (publisher; loads a history version into the draft) · restore (publisher; draft = original)
 * unpublish (publisher; articles only)
 */
export async function runDocAction<T>(id: string, user: CurrentUser, body: ActionBody, validate: (d: any) => T, original: () => T | null, opts: { publishCheck?: (d: T) => void } = {}) {
  const who = user.username;
  const need = (role: 'publisher') => { if (!can(user, role)) throw new Invalid('Publishing needs the publisher or admin role. Save as a draft and ask a publisher to review it.'); };
  let doc: Doc<T>;
  switch (body.action) {
    case 'saveDraft': {
      const data = validate(body.data);
      doc = await mutate<T>(id, (d) => { d.draft = data; d.draftAt = new Date().toISOString(); d.draftBy = who; });
      await logActivity(who, 'saved draft', docLabel(id));
      break;
    }
    case 'publish': {
      need('publisher');
      const sent = body.data !== undefined ? validate(body.data) : undefined;
      const cur = await readDoc<T>(id);
      const data = sent ?? cur.draft;
      if (data == null) throw new Invalid('There is no draft to publish.');
      opts.publishCheck?.(data);
      doc = await mutate<T>(id, (d) => { pushHistory(d, who, body.note); d.published = data; d.draft = null; d.publishedAt = new Date().toISOString(); d.publishedBy = who; });
      refresh(id);
      await logActivity(who, 'published', docLabel(id), body.note);
      break;
    }
    case 'discard': {
      doc = await mutate<T>(id, (d) => { d.draft = null; d.draftAt = undefined; d.draftBy = undefined; });
      await logActivity(who, 'discarded draft', docLabel(id));
      break;
    }
    case 'revert': {
      need('publisher');
      const cur = await readDoc<T>(id);
      const h = cur.history[Number(body.index)];
      if (!h) throw new Invalid('That version no longer exists.');
      doc = await mutate<T>(id, (d) => { d.draft = h.data ?? original(); d.draftAt = new Date().toISOString(); d.draftBy = who; });
      await logActivity(who, 'loaded old version into draft', docLabel(id), h.at);
      break;
    }
    case 'restore': {
      need('publisher');
      doc = await mutate<T>(id, (d) => { d.draft = original(); d.draftAt = new Date().toISOString(); d.draftBy = who; });
      await logActivity(who, 'loaded original version into draft', docLabel(id));
      break;
    }
    case 'unpublish': {
      need('publisher');
      doc = await mutate<T>(id, (d) => { pushHistory(d, who, 'unpublished'); if (!d.draft) d.draft = d.published; d.published = null; });
      refresh(id);
      await logActivity(who, 'unpublished', docLabel(id));
      break;
    }
    default:
      throw new Invalid('Unknown action.');
  }
  return doc;
}

export async function removePost(slug: string, user: CurrentUser) {
  if (!can(user, 'publisher')) throw new Invalid('Deleting needs the publisher or admin role.');
  await deleteDoc('post:' + slug);
  refresh('post:' + slug);
  await logActivity(user.username, 'deleted', 'Article /blog/' + slug);
}

export const validSlug = (s: string) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s) && s.length >= 3 && s.length <= 100 && !RESERVED_POST_SLUGS.includes(s);

/** consistent JSON errors for admin routes */
export function fail(e: unknown) {
  if (e instanceof Invalid) return NextResponse.json({ error: e.message }, { status: 400 });
  console.error('[cms]', e);
  return NextResponse.json({ error: 'Something went wrong on the server. ' + String((e as any)?.message || e) }, { status: 500 });
}

/** document state as sent to the editor (history without payloads) */
export function docState<T>(d: Doc<T>) {
  return {
    published: d.published, draft: d.draft, publishedAt: d.publishedAt, publishedBy: d.publishedBy, draftAt: d.draftAt, draftBy: d.draftBy,
    history: d.history.map((h, i) => ({ i, at: h.at, by: h.by, note: h.note, original: h.data == null })),
  };
}
