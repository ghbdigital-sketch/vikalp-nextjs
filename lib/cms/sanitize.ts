import 'server-only';
import * as cheerio from 'cheerio';

/**
 * Everything editors type passes through here before it is stored.
 * Whitelist only: unknown tags are unwrapped (text kept), all attributes dropped
 * except a safe href on links and class="nw" (no-wrap) on spans.
 *  - inline: text blocks inside the page design (bold, italic, links, line breaks, lists)
 *  - rich:   article sections (adds paragraphs and sub-headings)
 */
const INLINE = new Set(['b', 'strong', 'i', 'em', 'a', 'br', 'span', 'ul', 'ol', 'li', 'sup', 'sub']);
const RICH = new Set([...INLINE, 'p', 'h3']);

export function safeHref(h: string | undefined): string | null {
  if (!h) return null;
  h = h.trim();
  if (/^(https?:\/\/|tel:|mailto:)/i.test(h)) return h.replace(/["<>\s]/g, '');
  if (/^\/[^/]/.test(h) || h === '/' || /^#[\w-]+$/.test(h)) return h.replace(/["<>\s]/g, '');
  return null;
}

export function sanitizeHtml(html: string, mode: 'inline' | 'rich' = 'inline', maxLen = 20000): string {
  html = String(html ?? '').slice(0, maxLen * 2);
  const $ = cheerio.load(`<div id="__r">${html}</div>`, null, false);
  const root = $('#__r');
  const allowed = mode === 'rich' ? RICH : INLINE;

  // block-level wrappers that contenteditable produces
  root.find(mode === 'rich' ? 'div' : 'div, p').each((_, el) => {
    const e = $(el);
    if (mode === 'rich') { (el as any).tagName = 'p'; return; }
    e.before('<br>');
    e.replaceWith(e.contents());
  });
  root.find('script, style, iframe, object, embed, link, meta, svg, img, video, audio, form, input, button, textarea, select').remove();

  root.find('*').each((_, el) => {
    const node = el as any;
    const tag = (node.tagName || '').toLowerCase();
    const e = $(el);
    if (!allowed.has(tag)) {
      if (tag === 'u' || tag === 'font' || tag === 'mark') { e.replaceWith(e.contents()); return; }
      e.replaceWith(e.contents());
      return;
    }
    const attrs = { ...(node.attribs || {}) };
    for (const a of Object.keys(attrs)) e.removeAttr(a);
    if (tag === 'b') node.tagName = 'b';
    if (tag === 'strong') node.tagName = 'b';
    if (tag === 'em') node.tagName = 'i';
    if (tag === 'a') {
      const href = safeHref(attrs.href);
      if (!href) { e.replaceWith(e.contents()); return; }
      e.attr('href', href);
      if (/^https?:/i.test(href)) { e.attr('target', '_blank'); e.attr('rel', 'noopener'); }
    }
    if (tag === 'span') {
      if (/(^|\s)nw(\s|$)/.test(attrs.class || '')) e.attr('class', 'nw');
      else { e.replaceWith(e.contents()); }
    }
  });

  if (mode === 'rich') {
    // contenteditable leaves the first line as loose text: wrap loose inline runs in <p>
    const BLOCK = new Set(['p', 'ul', 'ol', 'h3']);
    let html = '', run = '', meaningful = false;
    const flush = () => { if (meaningful) html += '<p>' + run.replace(/^(\s|<br>)+|(\s|<br>)+$/g, '') + '</p>'; run = ''; meaningful = false; };
    for (const n of root.contents().toArray() as any[]) {
      if (n.type === 'tag' && BLOCK.has(n.name)) { flush(); html += $.html(n); }
      else { run += $.html(n); if (n.type === 'text' ? n.data.trim() : n.name !== 'br') meaningful = true; }
    }
    flush();
    root.html(html);
  }
  let out = root.html() || '';
  out = out.replace(/&nbsp;/g, ' ').replace(/(<br>\s*){3,}/g, '<br><br>').replace(/^(\s|<br>)+|(\s|<br>)+$/g, '').trim();
  if (mode === 'rich') out = out.replace(/(<br>\s*)+<\/p>/g, '</p>').replace(/<p>(\s|<br>)*<\/p>/g, '');
  return out.slice(0, maxLen);
}

export function sanitizeText(s: unknown, max = 500): string {
  return String(s ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
}

export const bi = (v: any, max = 500) => ({ hi: sanitizeText(v?.hi, max), en: sanitizeText(v?.en, max) });
