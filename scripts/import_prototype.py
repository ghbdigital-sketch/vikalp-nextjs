#!/usr/bin/env python3
"""
One-off importer: converts the IDF-approved HTML prototype (Vikalp_Website_v10)
into the content source used by the Next.js app.

    python3 scripts/import_prototype.py <path-to-Vikalp_Website_v10> content/

Outputs
  content/pages/<key>.html   bilingual page body (inside <main>), links normalised
                             to root-relative Hindi routes ("/garbhnirodh-ke-saadhan/antara")
  content/pages.json         route manifest: titles, descriptions, JSON-LD, body class
  content/game-data.json     myth game cards (with stable card_id values for analytics)
  content/compare-data.json  comparison tool data

Re-run only if a new prototype version replaces the approved content.
"""
import json, os, re, sys, glob

SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(os.path.join(OUT, 'pages'), exist_ok=True)

EXTERNAL = re.compile(r'^(https?:|tel:|mailto:|#|data:|javascript:)')


def to_route(page_dir, href):
    """'../../x/index.html?m=a#b' relative to page_dir -> '/x?m=a#b'"""
    if not href or EXTERNAL.match(href):
        return href
    hash_ = ''
    if '#' in href:
        href, h = href.split('#', 1)
        hash_ = '#' + h
    qs = ''
    if '?' in href:
        href, q = href.split('?', 1)
        qs = '?' + q
    p = os.path.normpath(os.path.join(page_dir, href)).replace('\\', '/')
    if p.startswith('../'):
        raise ValueError('link escapes site root: ' + href)
    if p == 'index.html' or p == '.':
        p = ''
    elif p.endswith('/index.html'):
        p = p[: -len('/index.html')]
    return '/' + p + qs + hash_


def rewrite_links(html, page_dir):
    html = re.sub(r'(href|src)="([^"]*)"',
                  lambda m: f'{m.group(1)}="{to_route(page_dir, m.group(2))}"', html)
    # hrefs inside embedded JSON (journey data)
    html = re.sub(r'"href": "([^"]*)"',
                  lambda m: f'"href": "{to_route(page_dir, m.group(1))}"', html)
    return html


def attr(tag, name):
    m = re.search(name + r'="([^"]*)"', tag)
    return m.group(1) if m else None


pages = []
for f in sorted(glob.glob(os.path.join(SRC, '**/index.html'), recursive=True)):
    rel = os.path.relpath(f, SRC).replace('\\', '/')
    page_dir = os.path.dirname(rel)
    route = '/' + page_dir if page_dir else '/'
    key = page_dir.replace('/', '__') or 'home'
    s = open(f, encoding='utf-8').read()

    html_tag = re.search(r'<html[^>]*>', s).group(0)
    desc_tag = re.search(r'<meta name="description"[^>]*>', s).group(0)
    body_tag = re.search(r'<body[^>]*>', s).group(0)
    ld = re.search(r'<script type="application/ld\+json">(.*?)</script>', s, re.S)

    main = re.search(r'<main id="main">(.*)</main>', s, re.S).group(1)
    main = rewrite_links(main, page_dir)

    tool = None
    if route == '/saadhan-tulna':
        tool = 'compare'
        cut = main.index('<div class="wrap layout"')
        main = main[:cut]
    elif route == '/sach-ya-suni-sunayi':
        tool = 'game'
        main = ''
    # home-page game strip: mark it so the analytics layer can fire tool_view(placement=home_strip)
    if route == '/':
        main = main.replace('<div class="tool g">',
                            '<div class="tool g" data-track-view="myth_game" data-placement="home_strip">', 1)

    open(os.path.join(OUT, 'pages', key + '.html'), 'w', encoding='utf-8').write(main)
    pages.append({
        'route': route,
        'key': key,
        'no': attr(body_tag, 'data-page'),
        'bodyClass': (attr(body_tag, 'class') or '').strip(),
        'tool': tool,
        'title': {'hi': attr(html_tag, 'data-title-hi'), 'en': attr(html_tag, 'data-title-en')},
        'description': {'hi': attr(desc_tag, 'data-hi'), 'en': attr(desc_tag, 'data-en')},
        'jsonLd': json.loads(ld.group(1)) if ld else None,
    })

order = lambda p: [int(x) if x.isdigit() else x for x in re.split(r'(\d+)', p['no'] or 'z')]
pages.sort(key=order)
json.dump(pages, open(os.path.join(OUT, 'pages.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)


def load_js(name):
    t = open(os.path.join(SRC, 'assets/js', name), encoding='utf-8').read()
    return json.loads(t.split('=', 1)[1].strip().rstrip(';'))


game = load_js('game-data.js')
CARD_IDS = ['infertility', 'iucd_moves', 'single_intercourse', 'chhaya_hormone_free', 'antara_5_years',
            'ec_abortion', 'condom_dual_protection', 'pills_stomach_ulcers', 'iucd_fertility_returns',
            'safe_days_reliable', 'free_at_govt', 'mala_n_weight']
assert len(game['cards']) == len(CARD_IDS), 'card set changed: update CARD_IDS'
for c, cid in zip(game['cards'], CARD_IDS):
    c['id'] = cid
for n in game['next']:
    n['href'] = to_route('sach-ya-suni-sunayi', n['href'])
json.dump(game, open(os.path.join(OUT, 'game-data.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

cmp = load_js('compare-data.js')
for m in cmp['methods']:
    m['href'] = to_route('saadhan-tulna', m['href'])
json.dump(cmp, open(os.path.join(OUT, 'compare-data.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

print(len(pages), 'pages imported')
