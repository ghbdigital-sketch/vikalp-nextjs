"""Responsive sweep: every page x every width. Flags horizontal scroll, content pushed off-screen,
header wrapping, and text smaller than 12px. Also screenshots the top of key pages per width."""
import json, os
from playwright.sync_api import sync_playwright

B = os.environ.get('SITE', 'http://localhost:3000')
OUT = 'qa/out/responsive'; os.makedirs(OUT, exist_ok=True)
pages = json.load(open('content/pages.json'))
DEVICES = [  # (width, height, mobile, label)
    (320, 640, True, 'small phone'), (360, 780, True, 'Android'), (375, 667, True, 'iPhone SE'), (390, 844, True, 'iPhone 14'),
    (414, 896, True, 'iPhone Plus'), (430, 932, True, 'iPhone Pro Max'), (600, 960, True, 'small tablet'),
    (744, 1133, True, 'iPad mini'), (768, 1024, True, 'iPad 9.7'), (810, 1080, True, 'iPad 10.2'), (820, 1180, True, 'iPad Air'),
    (834, 1194, True, 'iPad Pro 11'), (1024, 1366, True, 'iPad Pro 12.9'), (1024, 768, False, 'iPad landscape'),
    (1180, 820, False, 'iPad Air landscape'), (1280, 800, False, 'laptop 13'), (1366, 768, False, 'laptop'),
    (1440, 900, False, 'MacBook'), (1536, 864, False, 'laptop 15 scaled'), (1680, 1050, False, 'large'), (1920, 1080, False, 'desktop')]

CHECK = r"""
() => {
  const W = document.documentElement.clientWidth, out = {scroll: document.documentElement.scrollWidth - W, off: [], small: 0, header: 0};
  out.header = Math.round(document.querySelector('header .hd').getBoundingClientRect().height);
  const clipped = el => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p); if (/(auto|scroll|hidden|clip)/.test(o.overflowX)) return true } return false };
  for (const el of document.querySelectorAll('main *, header *, footer *, .help *')) {
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.position === 'fixed') continue;
    if ((r.right > W + 1 || r.left < -1) && !clipped(el)) out.off.push((el.className && el.className.baseVal === undefined ? el.tagName + '.' + el.className : el.tagName).slice(0, 60) + ' ' + Math.round(r.left) + '..' + Math.round(r.right));
    if (el.childNodes.length && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(cs.fontSize) < 12) out.small++;
  }
  out.off = [...new Set(out.off)].slice(0, 6);
  return out;
}
"""
FREEZE = "document.querySelectorAll('[data-rv]').forEach(e=>e.classList.add('in'))"
SHOT = {'/', '/garbhnirodh-ke-saadhan/antara', '/saadhan-tulna', '/sach-ya-suni-sunayi', '/sawal-jawab'}

res = []
with sync_playwright() as p:
    br = p.chromium.launch()
    for (w, h, mob, label) in DEVICES:
        ctx = br.new_context(viewport={'width': w, 'height': h}, is_mobile=mob, has_touch=mob, device_scale_factor=1)
        ctx.add_init_script("try{localStorage.setItem('vk-consent', JSON.stringify({v:2,analytics:false,ads:false,media:false}))}catch(e){}")
        pg = ctx.new_page()
        for page in pages:
            for lang in ('hi', 'en'):
                url = B + (('/en' + (page['route'] if page['route'] != '/' else '')) if lang == 'en' else page['route'])
                pg.goto(url, wait_until='load'); pg.evaluate('document.fonts.ready'); pg.evaluate(FREEZE)
                if page['route'] == '/saadhan-tulna':  # open the result table too
                    pg.click('#CL .pk[data-k=antara]'); pg.click('#CL .pk[data-k=condom]'); pg.click('#CGO'); pg.wait_for_timeout(150)
                r = pg.evaluate(CHECK); r.update(w=w, label=label, lang=lang, route=page['route']); res.append(r)
                if page['route'] in SHOT and lang == 'hi':
                    pg.screenshot(path=f"{OUT}/{w}x{h}_{page['key']}.png")
                if r['scroll'] > 0 or r['off']:
                    print(w, label, lang, page['route'], 'scroll', r['scroll'], r['off'], flush=True)
        print('done', w, label, 'header heights', sorted({x['header'] for x in res if x['w'] == w}), flush=True)
        ctx.close()
    br.close()
json.dump(res, open(OUT + '/results.json', 'w'), indent=1)
print('pages x widths checked:', len(res), ' with horizontal scroll:', sum(1 for r in res if r['scroll'] > 0), ' with off-screen content:', sum(1 for r in res if r['off']))
print('max small-text elements on a page:', max(r['small'] for r in res))
