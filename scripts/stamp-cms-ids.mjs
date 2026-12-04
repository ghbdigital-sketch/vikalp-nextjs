#!/usr/bin/env node
/**
 * Gives every editable piece of a page a permanent ID, so CMS edits stay attached to the
 * right text even if the surrounding markup is later changed by a developer.
 *
 *   data-k="bN"  each Hindi/English text pair (<span class="hi">…</span><span class="en">…</span>)
 *   data-l="lN"  each external link (e.g. YouTube) whose address editors may change
 *   data-q="qN"  each FAQ item (<details>), so editors can hide items or add new ones after them
 *   data-q="cN"  each article card on the blog index, so editors can hide "coming soon" cards
 *
 * Table-of-contents links repeat a section heading: they get the heading's ID, so one edit
 * updates both. Idempotent: existing IDs are kept; new elements get the next free number.
 * Run after adding or changing a page in content/pages:   node scripts/stamp-cms-ids.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import * as cheerio from 'cheerio';

const dir = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'content', 'pages');
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.html')).sort()) {
  const file = path.join(dir, f);
  const raw = fs.readFileSync(file, 'utf8');
  const $ = cheerio.load(raw, null, false);
  const next = {};
  for (const [attr, p] of [['k', 'b'], ['l', 'l'], ['q', 'q'], ['q', 'c']]) {
    const ns = [...raw.matchAll(new RegExp(`data-${attr}="${p}(\\d+)"`, 'g'))].map((m) => +m[1]);
    next[p] = ns.length ? Math.max(...ns) + 1 : 1;
  }
  const id = (p) => p + next[p]++;

  $('.hi').each((_, el) => {
    const hi = $(el), en = hi.next();
    if (!en.length || !en.hasClass('en')) return;
    if (hi.attr('data-k')) { en.attr('data-k', hi.attr('data-k')); return; }
    const a = hi.closest('a');
    if (a.length && (a.attr('href') || '').startsWith('#') && a.closest('.toc, .mtoc').length) {
      const hhi = $('#' + a.attr('href').slice(1)).find('.hi').first();
      if (hhi.attr('data-k') && hhi.html() === hi.html()) { hi.attr('data-k', hhi.attr('data-k')); en.attr('data-k', hhi.attr('data-k')); return; }
    }
    const k = id('b'); hi.attr('data-k', k); en.attr('data-k', k);
  });
  $('a[href^="http"]').each((_, el) => { if (!$(el).attr('data-l')) $(el).attr('data-l', id('l')); });
  $('details').each((_, el) => { if (!$(el).attr('data-q')) $(el).attr('data-q', id('q')); });
  $('.bcard').each((_, el) => { if (!$(el).attr('data-q')) $(el).attr('data-q', id('c')); });

  const out = $.html();
  if (out !== raw) fs.writeFileSync(file, out);
  console.log(f.padEnd(52), 'blocks', new Set(out.match(/data-k="b\d+"/g)).size, 'links', (out.match(/data-l=/g) || []).length, 'items', (out.match(/data-q=/g) || []).length);
}
