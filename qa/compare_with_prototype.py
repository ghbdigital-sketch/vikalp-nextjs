"""Pixel-compare every Next.js page with the v10 HTML prototype (same viewport, animations frozen)."""
import json, sys, os  # run from the project root: python3 qa/compare_with_prototype.py 1280,768,390
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops

PROTO = os.path.abspath(os.environ.get('PROTO', '../Vikalp_Website_v10'))  # unzipped HTML prototype
B = os.environ.get('SITE', 'http://localhost:3000')
OUT = 'qa/out/compare'
os.makedirs(OUT, exist_ok=True)
pages = json.load(open('content/pages.json'))
WIDTHS = [int(w) for w in (sys.argv[1] if len(sys.argv) > 1 else '1280,390').split(',')]

FREEZE = """
(() => {
  const st = document.createElement('style');
  st.textContent = '*,*:before,*:after{animation:none!important;transition:none!important;caret-color:transparent!important} .rprog{display:none!important}';
  document.head.appendChild(st);
  document.querySelectorAll('[data-rv]').forEach(e => { e.classList.add('in'); e.style.transitionDelay = '0ms' });
  document.querySelectorAll('[data-lock]').forEach(e => e.style.minHeight = '');
  document.querySelectorAll('[data-count]').forEach(n => { if (n.dataset.text) n.textContent = n.dataset.text });
  // footer: the Next build adds a "Cookie settings" link (approved privacy draft) - hide it for the comparison
  document.querySelectorAll('[data-consent-open]').forEach(e => { if (e.closest('footer')) e.remove() });
  window.scrollTo(0, 0);
})()
"""

results = []
with sync_playwright() as p:
    br = p.chromium.launch()
    for w in WIDTHS:
        h = 900 if w > 800 else 844
        ctx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1)
        ctx.add_init_script("try{localStorage.removeItem('vk-seen');localStorage.removeItem('vk-lang');localStorage.setItem('vk-consent', JSON.stringify({v:2,analytics:false,ads:false,media:false}))}catch(e){}")
        for pg_ in pages:
            for lang in ('hi', 'en'):
                route = pg_['route']
                if route == '/privacy-policy':
                    continue  # rebuilt from the privacy policy draft v2 on purpose
                proto_url = 'file://' + PROTO + (route if route != '/' else '') + '/index.html?lang=' + lang
                next_url = B + (('/en' + (route if route != '/' else '')) if lang == 'en' else route)
                shots = []
                for kind, url in (('proto', proto_url), ('next', next_url)):
                    pg = ctx.new_page()
                    pg.goto(url, wait_until='load')
                    pg.evaluate('document.fonts.ready')
                    pg.wait_for_timeout(700)
                    pg.evaluate(FREEZE)
                    pg.wait_for_timeout(250)
                    f = f"{OUT}/{w}_{lang}_{pg_['key']}_{kind}.png"
                    pg.screenshot(path=f, full_page=True)
                    pg.close()
                    shots.append(f)
                a, b = Image.open(shots[0]).convert('RGB'), Image.open(shots[1]).convert('RGB')
                hh = min(a.height, b.height)
                d = ImageChops.difference(a.crop((0, 0, w, hh)), b.crop((0, 0, w, hh))).convert('L').point(lambda x: 255 if x > 40 else 0)
                bbox = d.getbbox()
                ratio = sum(d.histogram()[255:]) / (w * hh)
                results.append({'w': w, 'lang': lang, 'route': route, 'h_proto': a.height, 'h_next': b.height,
                                'diff_px_ratio': round(ratio, 5), 'bbox': bbox})
                if bbox:
                    d.save(f"{OUT}/{w}_{lang}_{pg_['key']}_diff.png")
                else:
                    for s in shots: os.remove(s)
                print(w, lang, route, a.height, b.height, round(ratio * 100, 3), bbox, flush=True)
        ctx.close()
    br.close()
json.dump(results, open(OUT + '/results.json', 'w'), indent=1)
