import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import * as cheerio from 'cheerio';
import { readDocSync, listPostIdsSync, type Doc } from './store';
import gameBase from '@/content/game-data.json';
import compareBase from '@/content/compare-data.json';

export type Bi = { hi: string; en: string };
export type Mode = 'live' | 'preview';

/** Which version of a document to show: live = published; preview = draft if there is one */
export function pick<T>(d: Doc<T>, mode: Mode): T | null {
  return mode === 'preview' ? d.draft ?? d.published : d.published;
}

// ═════════════════════════════ PAGES ═════════════════════════════

export type FaqAdded = { id: string; after: string; q: Bi; a: Bi };
export type PageEdits = {
  blocks: Record<string, Partial<Bi>>;     // data-k -> new HTML per language
  links: Record<string, string>;            // data-l -> new href
  meta: { title?: Bi; description?: Bi };   // SEO title / meta description
  hidden: string[];                         // data-q items hidden (FAQ items, blog cards)
  faqAdded: FaqAdded[];                     // new FAQ items, inserted after an existing one
};
export const emptyPageEdits = (): PageEdits => ({ blocks: {}, links: {}, meta: {}, hidden: [], faqAdded: [] });

const PAGES_DIR = () => path.join(process.cwd(), 'content', 'pages');
export const baseHtml = (key: string) => fs.readFileSync(path.join(PAGES_DIR(), key + '.html'), 'utf8');

export function pageEdits(key: string, mode: Mode): PageEdits | null {
  const e = pick(readDocSync<PageEdits>('page:' + key), mode);
  return e ? { ...emptyPageEdits(), ...e } : null;
}

const S = (k: string | null, hi: string, en: string) =>
  `<span class="hi" lang="hi"${k ? ` data-k="${k}"` : ''}>${hi}</span><span class="en" lang="en"${k ? ` data-k="${k}"` : ''}>${en}</span>`;

/** apply saved edits to the bilingual page body (before the other language is stripped) */
export function applyPageEdits($: cheerio.CheerioAPI, e: PageEdits) {
  for (const [k, v] of Object.entries(e.blocks)) {
    if (v.hi !== undefined) $(`.hi[data-k="${k}"]`).html(v.hi);
    if (v.en !== undefined) $(`.en[data-k="${k}"]`).html(v.en);
  }
  for (const [l, href] of Object.entries(e.links)) $(`a[data-l="${l}"]`).attr('href', href);

  const lastAfter = new Map<string, any>();
  for (const f of e.faqAdded) {
    const tpl = $(`details[data-q="${f.after}"]`);
    if (!tpl.length) continue;
    const c = tpl.clone();
    c.attr('data-q', 'n' + f.id).removeAttr('open');
    c.find('[data-k]').removeAttr('data-k');
    c.find('summary .qt').html(S(null, f.q.hi, f.q.en));
    const qa = c.find('.qa');
    const btn = qa.find('.qx').clone();
    qa.empty().append(`<p>${S(null, f.a.hi, f.a.en)}</p>`).append(btn);
    const anchor = lastAfter.get(f.after) || tpl;
    anchor.after(c);
    lastAfter.set(f.after, c);
  }
  for (const q of e.hidden) $(`[data-q="${q}"]`).remove();
}

/** everything the page editor needs: text blocks with context, links, hideable items, FAQs */
export function describePage(key: string) {
  const $ = cheerio.load(baseHtml(key), null, false);
  const blocks: { k: string; where: string; section: string; hi: string; en: string }[] = [];
  const seen = new Set<string>();
  let section = 'Top of page';
  $('[data-k].hi, h2').each((_, el) => {
    const e = $(el);
    if (el.tagName === 'h2') { section = e.find('.hi').first().text().trim() || section; return; }
    const k = e.attr('data-k')!;
    if (seen.has(k)) return;
    seen.add(k);
    blocks.push({ k, where: whereLabel($, e), section, hi: e.html() || '', en: $(`.en[data-k="${k}"]`).first().html() || '' });
  });
  const links = $('a[data-l]').map((_, el) => {
    const a = $(el);
    const own = a.find('.hi').first().text().trim();
    const box = a.closest('.vbox, .vcard, .vid, li').find('.hi').first().text().trim();
    const sec = a.closest('.sec, section').find('h2 .hi, h3 .hi').first().text().trim();
    const kind = a.hasClass('vid') || a.find('.th').length ? 'Video thumbnail' : 'Link';
    const label = `${kind}: ${own || box || sec || a.attr('href')}${sec && (own || box) ? ' · ' + sec : ''}`;
    return { l: a.attr('data-l')!, href: a.attr('href') || '', label: label.slice(0, 140) };
  }).get();
  const items = $('[data-q]').map((_, el) => {
    const d = $(el);
    const kind = el.tagName === 'details' ? 'faq' : 'card';
    const title = (kind === 'faq' ? d.find('summary .hi') : d.find('b .hi')).first().text().trim();
    const group = kind === 'faq' ? (d.closest('.faqg').find('h2 .hi').first().text().trim() || d.closest('.sec').find('h2 .hi').first().text().trim()) : (d.hasClass('soon') ? 'Coming soon' : 'Published');
    return { q: d.attr('data-q')!, kind, title, group };
  }).get();
  return { blocks, links, items };
}

function whereLabel($: cheerio.CheerioAPI, e: cheerio.Cheerio<any>): string {
  const p = e.parent();
  if (e.closest('h1').length) return 'Main heading (H1)';
  if (e.closest('h2').length) return 'Section heading';
  if (e.closest('h3').length) return 'Sub-heading';
  if (e.closest('summary').length) return 'FAQ question';
  if (e.closest('.qa').length) return 'FAQ answer';
  if (e.closest('.answer').length) return 'Short answer box';
  if (e.closest('.crumb').length) return 'Breadcrumb';
  if (e.closest('.kick').length) return 'Label above heading';
  if (e.closest('button').length) return 'Button';
  if (e.closest('a').length) return 'Link text';
  if (e.closest('li').length) return 'List item';
  if (e.closest('th, td').length) return 'Table cell';
  if (e.closest('p').length) return 'Paragraph';
  if (p.is('b, strong')) return 'Bold label';
  return 'Text';
}

// ═════════════════════════════ ARTICLES ═════════════════════════════

export type Post = {
  slug: string;
  category: string; // blog filter: first | second | m | myth
  title: Bi;
  metaTitle: Bi;
  metaDescription: Bi;
  shortAnswer: Bi;   // inline HTML
  sections: { heading: Bi; body: Bi }[]; // body: rich HTML
  faqs: { q: Bi; a: Bi }[];
  next: { label: Bi; href: string }[];
  reviewer: Bi;
  image?: string;
  imageAlt?: Bi;
  date: string; // YYYY-MM-DD
};

export const CATEGORIES: { k: string; hi: string; en: string }[] = [
  { k: 'first', hi: 'पहला बच्चा', en: 'First baby' },
  { k: 'second', hi: 'बच्चों में अंतर', en: 'Next baby' },
  { k: 'm', hi: 'साधन', en: 'Methods' },
  { k: 'myth', hi: 'मिथक', en: 'Myths' },
];
/** slugs used by the built-in pages; new articles cannot take them */
export const RESERVED_POST_SLUGS = ['iucd-copper-t-lagwane-ka-sahi-samay', 'copper-t-ke-baad-pehle-3-mahine', 'period-ke-baad-safe-days', '72-ghante-beet-gaye-to'];

export function getPost(slug: string, mode: Mode): Post | null {
  if (!/^[a-z0-9-]{3,100}$/.test(slug)) return null;
  return pick(readDocSync<Post>('post:' + slug), mode);
}

export function listPosts(mode: Mode): Post[] {
  return listPostIdsSync().map((s) => getPost(s, mode)).filter((p): p is Post => !!p)
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}

const esc = (s: string) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const PHONE = '<svg class="ph" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.6 10.8a15.2 15.2 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.6a1 1 0 0 1-.25 1z"/></svg>';
export const CARD_ICON = '<svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="#2b1a22" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6h18l8 8v28H12z" fill="#ffffff"/><path d="M30 6v8h8" /><path d="M17 22h16M17 28h16M17 34h10" stroke="#e0116b"/></svg>';
const hero = () => fs.readFileSync(path.join(process.cwd(), 'content', 'templates', 'article-hero.svg'), 'utf8');

/** Article page body, same markup as the approved sample articles (bilingual, stripped later) */
export function postHtml(p: Post): string {
  const secs = p.sections.filter((s) => s.heading.hi || s.heading.en || s.body.hi || s.body.en);
  const toc: string[] = [];
  let body = '';
  secs.forEach((s, i) => {
    const id = 's' + (i + 1);
    toc.push(`<a href="#${id}">${S(null, esc(s.heading.hi), esc(s.heading.en))}</a>`);
    body += `<div class="sec" data-rv><h2 id="${id}">${S(null, esc(s.heading.hi), esc(s.heading.en))}</h2><div class="hi" lang="hi">${s.body.hi}</div><div class="en" lang="en">${s.body.en}</div></div>`;
  });
  const faqs = p.faqs.filter((f) => f.q.hi || f.q.en);
  if (faqs.length) {
    toc.push(`<a href="#sq">${S(null, 'जुड़े सवाल', 'Related questions')}</a>`);
    body += `<div class="sec" data-rv><h2 id="sq">${S(null, 'जुड़े सवाल', 'Related questions')}</h2>` +
      faqs.map((f) => `<details class="q" data-rv><summary><i aria-hidden="true">?</i><span class="qt">${S(null, esc(f.q.hi), esc(f.q.en))}</span><span class="pm" aria-hidden="true"></span></summary><div class="qa"><p>${S(null, f.a.hi, f.a.en)}</p><button type="button" class="qx">${S(null, 'जवाब बंद करें', 'Close answer')} <span aria-hidden="true">✕</span></button></div></details>`).join('') + '</div>';
  }
  const nx = p.next.filter((n) => n.href && (n.label.hi || n.label.en));
  if (nx.length) {
    toc.push(`<a href="#s9">${S(null, 'आगे क्या पढ़ें?', 'What to read next')}</a>`);
    body += `<div class="sec"><h2 id="s9">${S(null, 'आगे क्या पढ़ें?', 'What to read next')}</h2><div class="nsteps">` +
      nx.map((n) => `<a class="ns" href="${esc(n.href)}"><span>${S(null, esc(n.label.hi), esc(n.label.en))}</span><span aria-hidden="true">→</span></a>`).join('') + '</div></div>';
  }
  const art = (p.image
    ? `<div class="pill2 pimg"><img src="${esc(p.image)}" alt="" width="480" height="380" loading="eager"></div>`
    : `<div class="pill2">${hero()}</div>`);
  const reviewer = p.reviewer.hi || p.reviewer.en
    ? `<p class="rvw">${S(null, 'चिकित्सा समीक्षा: ' + esc(p.reviewer.hi), 'Medically reviewed by: ' + esc(p.reviewer.en))}</p>` : '';
  const date = p.date ? new Date(p.date + 'T00:00:00Z') : null;
  const dateTxt = date ? S(null, date.toLocaleDateString('hi-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }), date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })) : '';
  const words = (secs.map((s) => s.body.hi).join(' ') + p.shortAnswer.hi).replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  const mins = Math.max(1, Math.round(words / 180));

  return `<div class="phero"><i class="c1"></i><i class="c2"></i><div class="wrap phi"><div class="ptx"><nav class="crumb" aria-label="Breadcrumb"><a href="/">${S(null, 'मुख्य पेज', 'Home')}</a> <i>›</i> <a href="/blog">${S(null, 'नए लेख', 'Latest articles')}</a> <i>›</i> <span aria-current="page">${S(null, 'लेख', 'Article')}</span></nav><div class="kick">${S(null, 'लेख', 'Article')}</div><h1 class="ph1">${S(null, esc(p.title.hi), esc(p.title.en))}</h1></div><div class="htools"><span class="rt">⏱ ${S(null, mins + ' मिनट में पढ़ें', mins + ' min read')}</span><button type="button" class="lsn" data-listen hidden><span class="lsi" aria-hidden="true"><i></i><i></i><i></i></span><span class="l1">${S(null, 'सुनें', 'Listen')}</span><span class="l2">${S(null, 'रोकें', 'Stop')}</span></button></div>${art}</div></div>` +
    (p.shortAnswer.hi || p.shortAnswer.en ? `<div class="wrap"><div class="answer"><div class="al">${S(null, 'छोटा जवाब', 'SHORT ANSWER')}</div><p>${S(null, p.shortAnswer.hi, p.shortAnswer.en)}</p></div></div>` : '') +
    `<div class="wrap layout"><article class="prose post">${dateTxt || reviewer ? `<p class="pmeta">${dateTxt}</p>${reviewer}` : ''}` +
    (toc.length > 1 ? `<nav class="mtoc" aria-label="On this page"><b>${S(null, 'इस पेज पर:', 'On this page:')}</b>${toc.join('')}</nav>` : '') +
    body +
    `<div class="fb" data-rv data-page="post-${esc(p.slug)}"><b>${S(null, 'क्या यह जानकारी आपके काम की थी?', 'Was this information useful?')}</b><div class="fbb"><button type="button" data-v="1">👍 ${S(null, 'हाँ', 'Yes')}</button><button type="button" data-v="0">👎 ${S(null, 'नहीं', 'No')}</button></div><p class="fbt" hidden>${S(null, 'धन्यवाद! आपकी राय से हम यह वेबसाइट और बेहतर बनाएँगे।', 'Thank you! Your feedback helps us improve this website.')}</p></div></article>` +
    `<aside class="toc">${toc.length ? `<nav aria-label="On this page"><b>${S(null, 'इस पेज पर', 'ON THIS PAGE')}</b>${toc.join('')}</nav>` : ''}<div class="minihelp"><small>${S(null, 'सखी हेल्पलाइन · टोल-फ़्री', 'Sakhi Helpline · Toll-free')}</small><b>1800 202 5862</b><small>${S(null, 'सुबह 8 से रात 8 बजे तक', '8 am to 8 pm')}</small><a href="tel:18002025862" class="btn dark">${PHONE}${S(null, 'अभी कॉल करें', 'Call now')}</a></div></aside></div>`;
}

/** blog index card for a CMS article */
export function postCard(p: Post): string {
  const c = CATEGORIES.find((x) => x.k === p.category) || CATEGORIES[2];
  return `<a class="bcard" data-g="${esc(c.k)}" data-rv href="/blog/${esc(p.slug)}"><span class="bt0"></span><span class="bb"><span class="bic">${CARD_ICON}</span><span class="tag">${S(null, c.hi, c.en)}</span><b>${S(null, esc(p.title.hi), esc(p.title.en))}</b><span class="rd">${S(null, 'पढ़ें', 'Read')} →</span></span></a>`;
}

export function postJsonLd(p: Post, lang: 'hi' | 'en', url: string) {
  const t = (v: Bi) => (lang === 'en' ? v.en : v.hi);
  const strip = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const graph: any[] = [{
    '@type': 'Article', headline: t(p.title), description: t(p.metaDescription) || strip(t(p.shortAnswer)), inLanguage: lang, url,
    datePublished: p.date || undefined, publisher: { '@type': 'Organization', name: 'Vikalp' },
    ...(t(p.reviewer) ? { reviewedBy: { '@type': 'Person', name: t(p.reviewer) } } : {}),
    ...(p.image ? { image: p.image } : {}),
  }];
  const faqs = p.faqs.filter((f) => t(f.q) && t(f.a));
  if (faqs.length) graph.push({ '@type': 'FAQPage', inLanguage: lang, mainEntity: faqs.map((f) => ({ '@type': 'Question', name: t(f.q), acceptedAnswer: { '@type': 'Answer', text: strip(t(f.a)) } })) });
  return { '@context': 'https://schema.org', '@graph': graph };
}

// ═════════════════════════════ TOOLS ═════════════════════════════

export type GameCard = { id: string; hi: string; en: string; ans: boolean; whi: string; wen: string };
export type GameData = typeof gameBase & { cards: GameCard[] };
export type GameEdits = { intro: Bi; cards: GameCard[]; bands: { bhi: string; ben: string; mhi: string; men: string }[] };

export function getGameData(mode: Mode): GameData {
  const base = gameBase as GameData;
  const e = pick(readDocSync<GameEdits>('game'), mode);
  if (!e) return base;
  return {
    ...base,
    intro: e.intro || base.intro,
    cards: e.cards?.length === base.cards.length ? e.cards : base.cards,
    bands: base.bands.map((b, i) => ({ ...b, ...(e.bands?.[i] || {}) })),
  };
}

type Side = Record<string, string | string[]>;
export type CompareData = { methods: { k: string; icon: string; href: string; tags: string[]; hi: Side; en: Side }[]; filters: { k: string; hi: string; en: string; dhi: string; den: string }[]; rows: { k: string; hi: string; en: string; star: number }[] };
export type CompareEdits = { methods: { k: string; hi: Side; en: Side }[]; filters: { k: string; hi: string; en: string; dhi: string; den: string }[]; rows: { k: string; hi: string; en: string }[] };

export function getCompareData(mode: Mode): CompareData {
  const base = compareBase as CompareData;
  const e = pick(readDocSync<CompareEdits>('compare'), mode);
  if (!e) return base;
  return {
    methods: base.methods.map((m) => { const x = e.methods?.find((y) => y.k === m.k); return x ? { ...m, hi: { ...m.hi, ...x.hi }, en: { ...m.en, ...x.en } } : m; }),
    filters: base.filters.map((f) => ({ ...f, ...(e.filters?.find((y) => y.k === f.k) || {}) })),
    rows: base.rows.map((r) => { const x = e.rows?.find((y) => y.k === r.k); return x ? { ...r, hi: x.hi, en: x.en } : r; }),
  };
}
