import 'server-only';
import * as cheerio from 'cheerio';
import type { Metadata } from 'next';
import pagesJson from '@/content/pages.json';
import { SITE_URL, localize, type Lang, type Bi } from './site';
import { docVersion, listPostIdsSync } from './cms/store';
import { baseHtml, pageEdits, applyPageEdits, getPost, listPosts, postHtml, postCard, postJsonLd, RESERVED_POST_SLUGS, type Mode, type Post } from './cms/model';

export type PageEntry = {
  route: string;
  key: string;
  no: string;
  bodyClass: string;
  tool: 'compare' | 'game' | null;
  title: Bi;
  description: Bi;
  jsonLd: any;
};

export const PAGES = pagesJson as PageEntry[];

export type Resolved =
  | { kind: 'page'; route: string; page: PageEntry }
  | { kind: 'post'; route: string; post: Post };

/** route -> built-in page, or a CMS article under /blog/<slug> */
export function resolveRoute(slug: string[] | undefined, mode: Mode): Resolved | null {
  const route = '/' + (slug || []).map(decodeURIComponent).join('/');
  const page = PAGES.find((p) => p.route === route);
  if (page) return { kind: 'page', route, page };
  const m = route.match(/^\/blog\/([a-z0-9-]+)$/);
  if (m && !RESERVED_POST_SLUGS.includes(m[1])) {
    const post = getPost(m[1], mode);
    if (post) return { kind: 'post', route, post };
  }
  return null;
}

export function staticParams() {
  const base = PAGES.map((p) => ({ slug: p.route === '/' ? [] : p.route.slice(1).split('/') }));
  const posts = listPosts('live').map((p) => ({ slug: ['blog', p.slug] }));
  return [...base, ...posts];
}

const cache = new Map<string, string>();

/** strip the other language and keep internal links in this language */
function finish($: cheerio.CheerioAPI, lang: Lang) {
  $(lang === 'en' ? '.hi' : '.en').remove();
  if (lang === 'en') {
    $('a[href^="/"]').each((_, el) => { const a = $(el); a.attr('href', localize(a.attr('href')!, 'en')); });
    $('script.jdata').each((_, el) => {
      const s = $(el);
      const data = JSON.parse(s.text());
      data.forEach((d: any) => (d.href = localize(d.href, 'en')));
      s.text(JSON.stringify(data));
    });
  }
  $('[data-lock]').removeAttr('data-lock');
  $('[data-k]').removeAttr('data-k');
  $('[data-l]').removeAttr('data-l');
}

/** bilingual body of a built-in page with CMS edits applied */
function editedDom(page: PageEntry, mode: Mode) {
  const $ = cheerio.load(baseHtml(page.key), null, false);
  const e = pageEdits(page.key, mode);
  if (e) applyPageEdits($, e);
  if (page.key === 'blog') {
    const posts = listPosts(mode);
    if (posts.length) $('#BG').prepend(posts.map(postCard).join(''));
  }
  return $;
}

export function pageHtml(page: PageEntry, lang: Lang, mode: Mode = 'live'): string {
  const ver = docVersion('page:' + page.key) + (page.key === 'blog' ? ':' + listPostIdsSync().map((s) => docVersion('post:' + s)).join(',') : '');
  const ck = `${page.key}:${lang}:${ver}`;
  if (mode === 'live' && cache.has(ck)) return cache.get(ck)!;
  const $ = editedDom(page, mode);
  finish($, lang);
  const html = $.html();
  if (mode === 'live') cache.set(ck, html);
  return html;
}

export function postBodyHtml(post: Post, lang: Lang): string {
  const $ = cheerio.load(postHtml(post), null, false);
  finish($, lang);
  return $.html();
}

const urls = (route: string) => ({ hi: SITE_URL + (route === '/' ? '/' : route), en: SITE_URL + localize(route, 'en') });

function meta(route: string, lang: Lang, title: string, description: string, type: 'website' | 'article', image?: string): Metadata {
  const u = urls(route);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: lang === 'en' ? u.en : u.hi, languages: { 'hi-IN': u.hi, 'en-IN': u.en, 'x-default': u.hi } },
    openGraph: { title, description, type, url: lang === 'en' ? u.en : u.hi, siteName: 'Vikalp', locale: lang === 'en' ? 'en_IN' : 'hi_IN', images: [{ url: image ? (image.startsWith('http') ? image : SITE_URL + image) : SITE_URL + '/assets/img/sakhi.webp' }] },
    twitter: { card: 'summary_large_image', title, description },
    ...(process.env.NEXT_PUBLIC_NOINDEX === '1' ? { robots: { index: false, follow: false } } : {}),
  };
}

export function pageMetadata(page: PageEntry, lang: Lang, mode: Mode = 'live'): Metadata {
  const m = pageEdits(page.key, mode)?.meta || {};
  const title = m.title?.[lang] || page.title[lang] || page.title.hi;
  const description = m.description?.[lang] || page.description[lang] || page.description.hi;
  return meta(page.route, lang, title, description, page.route.startsWith('/blog/') ? 'article' : 'website');
}

export function postMetadata(post: Post, lang: Lang): Metadata {
  const t = (v: Bi) => v[lang] || v.hi;
  const title = t(post.metaTitle) || t(post.title) + ' | Vikalp';
  const description = t(post.metaDescription) || t(post.shortAnswer).replace(/<[^>]+>/g, '').slice(0, 160);
  return meta('/blog/' + post.slug, lang, title, description, 'article', post.image);
}

export function postLd(post: Post, lang: Lang) {
  return postJsonLd(post, lang, SITE_URL + localize('/blog/' + post.slug, lang));
}

/**
 * JSON-LD: the approved schema, kept in step with the page as edited.
 * Page-level nodes get this language's (edited) title and description; FAQ schema is rebuilt
 * from the questions on the page, so an edited or hidden FAQ never leaves stale schema behind.
 */
export function pageJsonLd(page: PageEntry, lang: Lang, mode: Mode = 'live'): any {
  if (!page.jsonLd) return null;
  const ld = JSON.parse(JSON.stringify(page.jsonLd));
  const graph: any[] = ld['@graph'] || [ld];
  const url = SITE_URL + localize(page.route, lang);
  const md = pageMetadata(page, lang, mode);
  const title = String((md.title as any)?.absolute || page.title[lang]);
  const description = String(md.description || '');
  const norm = (s: string) => s.replace(/\s+/g, ' ').trim();

  const base$ = cheerio.load(baseHtml(page.key), null, false);
  const qOf = new Map<string, string>(); // base Hindi question text -> data-q
  base$('details[data-q]').each((_, d) => { qOf.set(norm(base$(d).find('summary .hi').first().text()), base$(d).attr('data-q')!); });
  const $ = editedDom(page, mode);
  const cls = '.' + lang;
  const qa = (d: cheerio.Cheerio<any>) => {
    const q = norm(d.find('summary ' + cls).first().text());
    const body = d.find('.qa').clone(); body.find('.qx').remove();
    const a = norm(body.find(cls).map((_, e) => $(e).text()).get().join(' '));
    return q && a ? { '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } } : null;
  };

  const out: any[] = [];
  for (const n of graph) {
    const type = String(n['@type']);
    if (type === 'FAQPage') {
      const items: any[] = [];
      for (const q of n.mainEntity || []) {
        const id = qOf.get(norm(q.name));
        if (!id) { if (lang === 'hi') items.push(q); continue; }
        const d = $(`details[data-q="${id}"]`);
        if (!d.length) continue; // hidden by an editor
        const x = qa(d); if (x) items.push(x);
        let nx = d.next();
        while (nx.is('details') && (nx.attr('data-q') || '').startsWith('n')) { const y = qa(nx); if (y) items.push(y); nx = nx.next(); }
      }
      if (items.length) out.push({ ...n, mainEntity: items, inLanguage: lang });
      continue;
    }
    if (/WebPage|Article|WebApplication|Quiz|Blog/.test(type)) {
      const plain = title.replace(/\s*\|\s*(Vikalp|विकल्प)$/, '');
      const node: any = { ...n, inLanguage: lang, url };
      if (n.name !== undefined) node.name = title;
      if (n.headline !== undefined) node.headline = plain;
      if (n.description !== undefined || lang === 'en') node.description = description;
      out.push(node);
      continue;
    }
    out.push(n); // Organization, WebSite
  }
  return ld['@graph'] ? { ...ld, '@graph': out } : out[0];
}
