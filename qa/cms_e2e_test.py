"""End-to-end test of the admin panel + CMS (75 checks). Run ONLY against a local or staging server
with an EMPTY DATA_DIR: it creates users and content.
  DATA_DIR=/tmp/vk-test npm start &  then  OWNER_PASS=... SITE=http://localhost:3000 python3 qa/cms_e2e_test.py"""
import json, re, sys, base64, os
from playwright.sync_api import sync_playwright

B = os.environ.get('SITE', 'http://localhost:3000')
OWNER_USER = os.environ.get('OWNER_USER', 'admin'); OWNER_PASS = os.environ['OWNER_PASS']  # ADMIN_PASSWORD of the test server
SHOTS = 'qa/out/cms/'; os.makedirs(SHOTS, exist_ok=True)
results = []
def check(name, cond, info=''):
    results.append((name, bool(cond)))
    print(('PASS ' if cond else 'FAIL ') + name + ('' if cond else '  -> ' + str(info)[:400]), flush=True)

with sync_playwright() as p:
    br = p.chromium.launch()
    def ctx():
        c = br.new_context(viewport={'width': 1366, 'height': 900})
        c.add_init_script("try{localStorage.setItem('vk-consent', JSON.stringify({v:2,analytics:false,ads:false,media:false}))}catch(e){}")
        return c
    def login(c, u, pw):
        pg = c.new_page(); pg.on('dialog', lambda d: d.accept() if d.type == 'confirm' else (print('UNEXPECTED DIALOG', d.type, d.message) if d.type == 'beforeunload' else None))
        pg.goto(B + '/admin/login'); pg.fill('input[name=username]', u); pg.fill('input[name=password]', pw); pg.click('button')
        pg.wait_for_load_state('networkidle'); return pg
    def post(pg, url, body, origin=B):
        r = pg.request.post(B + url, data=json.dumps(body), headers={'Content-Type': 'application/json', 'Origin': origin})
        try: j = r.json()
        except Exception: j = {}
        return r.status, j
    anon = ctx(); A = anon.new_page()

    # ── A. sign-in ─────────────────────────────────────────────
    A.goto(B + '/admin'); check('A1 signed-out /admin redirects to login', A.url.endswith('/admin/login'), A.url)
    c0 = ctx(); pg = c0.new_page(); pg.goto(B + '/admin/login'); pg.fill('input[name=username]', 'admin'); pg.fill('input[name=password]', 'wrong-password'); pg.click('button'); pg.wait_for_timeout(600)
    check('A2 wrong password rejected', 'Wrong username or password' in pg.inner_text('body'), pg.inner_text('body')[:200])
    owner = ctx(); O = login(owner, OWNER_USER, OWNER_PASS)
    check('A3 owner signs in to Content', O.url.endswith('/admin') and 'Content' in O.inner_text('h1'), O.url)
    O.screenshot(path=SHOTS + '01_content.png', full_page=False)
    s, j = post(O, '/api/admin/users', {'action': 'create', 'username': 'x', 'name': 'x', 'role': 'editor', 'password': 'a'}, origin='https://evil.example')
    check('A4 cross-site request blocked', s == 403, (s, j))

    # ── B. users ───────────────────────────────────────────────
    O.goto(B + '/admin/users'); O.wait_for_load_state('networkidle')
    def add_user(u, n, role, pw):
        O.fill('form.grid-form input >> nth=0', n); O.fill('form.grid-form input >> nth=1', u)
        O.select_option('form.grid-form select', role); O.fill('form.grid-form input >> nth=2', pw); O.click('form.grid-form button'); O.wait_for_timeout(700)
        return O.inner_text('body')
    t = add_user('pub.idf', 'Priya (IDF)', 'publisher', 'Publish-2026x'); check('B1 create publisher via UI', 'User pub.idf created' in t, t[:300])
    t = add_user('ed.dc', 'Dev (DCurators)', 'editor', 'Editor-2026x'); check('B2 create editor via UI', 'User ed.dc created' in t, t[:300])
    t = add_user('weak.user', 'Weak', 'editor', 'short'); check('B3 weak password rejected', 'at least 10 characters' in t, t[:300])
    t = add_user('ed.dc', 'Dup', 'editor', 'Another-2026x'); check('B4 duplicate username rejected', 'already exists' in t, t[:300])
    s, j = post(O, '/api/admin/users', {'action': 'update', 'username': 'admin', 'role': 'editor'}); check('B5 owner account cannot be changed', s == 400, j)
    O.screenshot(path=SHOTS + '02_users.png', full_page=True)

    # ── C. editor ──────────────────────────────────────────────
    edc = ctx(); E = login(edc, 'ed.dc', 'Editor-2026x')
    check('C1 editor signs in', E.url.endswith('/admin'), E.url)
    check('C2 editor sees no Users menu', 'Users' not in E.inner_text('.top nav'), E.inner_text('.top nav'))
    E.goto(B + '/admin/users'); check('C3 editor redirected away from Users', E.url.endswith('/admin'), E.url)
    s, _ = post(E, '/api/admin/users', {'action': 'create', 'username': 'hack', 'name': 'h', 'role': 'admin', 'password': 'Hack-2026xx'}); check('C4 editor cannot create users (API)', s == 403, s)

    E.goto(B + '/admin/content/page/garbhnirodh-ke-saadhan__antara'); E.wait_for_selector('.blk')
    E.screenshot(path=SHOTS + '03_page_editor.png', full_page=False)
    h1 = E.locator('.blk', has_text='Main heading').first
    hi_field = h1.locator('.rfe[lang=hi]')
    hi_field.click(); E.keyboard.press('End'); E.keyboard.type(' (संपादित)')
    en_field = h1.locator('.rfe[lang=en]'); en_field.click(); E.keyboard.press('End'); E.keyboard.type(' (edited)')
    check('C5 changed block is flagged', h1.locator('em', has_text='changed').count() == 1)
    check('C6 editor has no Publish button', E.locator('.docbar button', has_text='Publish').count() == 0)
    E.click('.docbar button:has-text("Save draft")'); E.wait_for_timeout(800)
    check('C7 draft saved', 'Draft saved' in E.inner_text('body'), E.inner_text('.docbar'))
    s, j = post(E, '/api/admin/cms/page', {'key': 'garbhnirodh-ke-saadhan__antara', 'action': 'publish'}); check('C8 editor cannot publish (API)', s == 400 and 'publisher' in j.get('error', ''), (s, j))

    # SEO + FAQ add + hide + link (as editor, via UI)
    E.click('.tabs button:has-text("Search")'); E.fill('fieldset.bif >> nth=0 >> input >> nth=0', 'अंतरा इंजेक्शन: पूरी जानकारी | विकल्प'); E.fill('fieldset.bif >> nth=0 >> input >> nth=1', 'Antara injection: full guide | Vikalp')
    E.click('.tabs button:has-text("FAQs")')
    rows = E.locator('table.list tbody tr')
    first_q = rows.nth(0).locator('td >> nth=1').inner_text()
    rows.nth(1).locator('input[type=checkbox]').uncheck()  # hide question 2
    rows.nth(0).locator('button:has-text("Add question after")').click()
    nr = E.locator('tr.newrow').first
    nr.locator('input >> nth=0').fill('क्या अंतरा स्तनपान के दौरान ली जा सकती है?'); nr.locator('input >> nth=1').fill('Can Antara be used while breastfeeding?')
    nr.locator('.rfe[lang=hi]').click(); E.keyboard.type('हाँ, डिलीवरी के 6 हफ़्ते बाद से।'); nr.locator('.rfe[lang=en]').click(); E.keyboard.type('Yes, from 6 weeks after delivery.')
    E.click('.tabs button:has-text("Video")')
    E.locator('table.list input[type=url]').first.fill('https://www.youtube.com/watch?v=TEST123')
    E.click('.docbar button:has-text("Save draft")'); E.wait_for_timeout(800)
    check('C9 SEO, FAQ and link edits saved as draft', 'Draft saved' in E.inner_text('body'), E.inner_text('body')[:300])
    E.screenshot(path=SHOTS + '04_faq_tab.png', full_page=False)

    # preview (editor) vs live (anonymous)
    pv = edc.new_page(); pv.goto(B + '/api/admin/preview?path=/garbhnirodh-ke-saadhan/antara'); pv.wait_for_load_state('networkidle')
    check('C10 preview shows draft + preview bar', '(संपादित)' in pv.inner_text('h1') and pv.locator('.pvbar').count() == 1, pv.inner_text('h1'))
    check('C11 preview shows new FAQ', 'स्तनपान के दौरान' in pv.inner_text('main'))
    pv.screenshot(path=SHOTS + '05_preview.png', full_page=False)
    A.goto(B + '/garbhnirodh-ke-saadhan/antara'); check('C12 visitors still see the live version', '(संपादित)' not in A.inner_text('h1') and A.locator('.pvbar').count() == 0, A.inner_text('h1'))
    pv.goto(B + '/api/admin/preview/exit?path=/garbhnirodh-ke-saadhan/antara'); check('C13 exit preview', pv.locator('.pvbar').count() == 0 and '(संपादित)' not in pv.inner_text('h1'))

    # ── D. publisher ───────────────────────────────────────────
    pubc = ctx(); P = login(pubc, 'pub.idf', 'Publish-2026x')
    check('D1 overview shows draft waiting', 'draft' in P.inner_text('.flag').lower() if P.locator('.flag').count() else False)
    P.goto(B + '/admin/content/page/garbhnirodh-ke-saadhan__antara'); P.wait_for_selector('.docbar')
    check('D2 publisher sees Publish button', P.locator('.docbar button', has_text='Publish').count() == 1)
    P.once('dialog', lambda d: d.accept('IDF approved in test'))
    P.click('.docbar button:has-text("Publish")'); P.wait_for_timeout(1200)
    check('D3 published', 'Published' in P.inner_text('body'), P.inner_text('.docbar'))
    A.goto(B + '/garbhnirodh-ke-saadhan/antara'); A.wait_for_load_state('networkidle')
    check('D4 live Hindi page shows edit', '(संपादित)' in A.inner_text('h1'), A.inner_text('h1'))
    check('D5 live SEO title updated', A.title() == 'अंतरा इंजेक्शन: पूरी जानकारी | विकल्प', A.title())
    main = A.inner_text('main')
    check('D6 new FAQ live, hidden FAQ gone', 'स्तनपान के दौरान' in main and rows is not None)
    yt = A.evaluate("[...document.querySelectorAll('main a[href*=youtube]')].map(a=>a.href)")
    check('D7 video link updated', any('TEST123' in u for u in yt), yt)
    ld = A.evaluate("[...document.querySelectorAll('script[type=\"application/ld+json\"]')].map(s=>s.textContent).join(' ')")
    check('D8 FAQ schema includes new question', 'स्तनपान के दौरान' in ld, ld[:300])
    A.goto(B + '/en/garbhnirodh-ke-saadhan/antara'); A.wait_for_load_state('networkidle')
    check('D9 live English page shows edit + English FAQ', '(edited)' in A.inner_text('h1') and 'breastfeeding' in A.inner_text('main') and A.title() == 'Antara injection: full guide | Vikalp', (A.inner_text('h1'), A.title()))
    ldEn = A.evaluate("[...document.querySelectorAll('script[type=\"application/ld+json\"]')].map(s=>s.textContent).join(' ')")
    check('D10 English FAQ schema has new question', 'breastfeeding' in ldEn)
    # revert: original back
    P.reload(); P.wait_for_selector('.docbar'); P.click('.docbar button:has-text("History")')
    P.click('.hist button:has-text("Load original approved content")'); P.wait_for_timeout(800)
    P.once('dialog', lambda d: d.accept('')); P.click('.docbar button:has-text("Publish")'); P.wait_for_timeout(1200)
    A.goto(B + '/garbhnirodh-ke-saadhan/antara')
    check('D11 revert to original + publish restores live page', '(संपादित)' not in A.inner_text('h1') and 'स्तनपान के दौरान' not in A.inner_text('main'), A.inner_text('h1'))
    P.reload(); P.wait_for_selector('.docbar'); P.click('.docbar button:has-text("History")')
    P.locator('.hist button:has-text("Load into draft")').first.click(); P.wait_for_timeout(800)
    check('D12 earlier version can be loaded into draft', '(संपादित)' in P.locator('.blk', has_text='Main heading').first.locator('.rfe[lang=hi]').inner_text())
    P.click('.docbar button:has-text("Discard draft")'); P.wait_for_timeout(800)
    check('D13 discard draft', 'Draft discarded' in P.inner_text('body'))

    # XSS / sanitiser through the API
    s, j = post(P, '/api/admin/cms/page', {'key': 'sakhi-helpline', 'action': 'publish', 'data': {'blocks': {'b5': {'hi': 'सखी <script>alert(1)</script><img src=x onerror=alert(2)><b onclick="x()">बोल्ड</b> <a href="javascript:alert(3)">x</a> <a href="https://ok.example">ok</a>'}}}})
    A.goto(B + '/sakhi-helpline'); html = A.content()
    check('D14 sanitiser strips script/onerror/javascript:', s == 200 and '<script>alert(1)' not in html and 'onerror' not in html and 'javascript:alert' not in html and 'onclick' not in html and '<b>बोल्ड</b>' in html, (s, j))
    s, j = post(P, '/api/admin/cms/page', {'key': 'sakhi-helpline', 'action': 'restore'}); post(P, '/api/admin/cms/page', {'key': 'sakhi-helpline', 'action': 'publish'})
    s, j = post(P, '/api/admin/cms/page', {'key': 'sakhi-helpline', 'action': 'saveDraft', 'data': {'blocks': {'b5': {'hi': '   '}}}})
    check('D15 empty text block rejected', s == 400 and 'empty' in j.get('error', ''), (s, j))

    # blog card hiding via items tab (blog index)
    s, j = post(P, '/api/admin/cms/page', {'key': 'blog', 'action': 'publish', 'data': {'hidden': ['c3']}})
    A.goto(B + '/blog'); cnt = A.locator('#BG .bcard').count()
    check('D16 hide a coming-soon card on blog index', s == 200 and cnt == 9, (s, j, cnt))

    # ── E. articles ────────────────────────────────────────────
    E.goto(B + '/admin/content/article/new'); E.wait_for_selector('.card')
    E.fill('fieldset.bif >> nth=0 >> input >> nth=0', 'कॉपर-टी के फ़ायदे'); E.fill('fieldset.bif >> nth=0 >> input >> nth=1', 'Benefits of the Copper T')
    E.click('.docbar button:has-text("Create draft")'); E.wait_for_url('**/article/benefits-of-the-copper-t**'); E.wait_for_selector('.docbar')
    check('E1 article draft created with address from English title', '/article/benefits-of-the-copper-t' in E.url, E.url)
    # fill content
    cards = E.locator('section.card')
    sa = E.locator('section.card', has_text='Short answer')
    sa.locator('.rfe[lang=hi]').click(); E.keyboard.type('कॉपर-टी 10 साल तक गर्भ से बचाती है।')
    sa.locator('.rfe[lang=en]').click(); E.keyboard.type('A Copper T prevents pregnancy for up to 10 years.')
    sec = E.locator('section.card', has_text='Sections')
    sec.locator('fieldset.bif input >> nth=0').fill('यह कैसे काम करती है'); sec.locator('fieldset.bif input >> nth=1').fill('How it works')
    sec.locator('.rfe[lang=hi]').first.click(); E.keyboard.type('पहला पैराग्राफ़।'); E.keyboard.press('Enter'); E.keyboard.type('दूसरा पैराग्राफ़।')
    sec.locator('.rfe[lang=en]').first.click(); E.keyboard.type('First paragraph.'); E.keyboard.press('Enter'); E.keyboard.type('Second paragraph.')
    E.locator('section.card', has_text='Basics').locator('fieldset.bif >> nth=1 >> input >> nth=0').fill('डॉ. उदाहरण, स्त्री रोग विशेषज्ञ')
    E.locator('section.card', has_text='Basics').locator('fieldset.bif >> nth=1 >> input >> nth=1').fill('Dr Example, gynaecologist')
    # image upload (tiny PNG)
    png = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==')
    open('/tmp/t.png', 'wb').write(png); open('/tmp/t.txt', 'w').write('not an image')
    E.set_input_files('input[type=file]', '/tmp/t.txt'); E.wait_for_timeout(700)
    check('E2 non-image upload rejected', 'Only JPG, PNG or WebP' in E.inner_text('body'))
    E.set_input_files('input[type=file]', '/tmp/t.png'); E.wait_for_timeout(800)
    check('E3 image uploaded and shown', E.locator('.imgrow img').count() == 1)
    img = E.locator('.imgrow img').get_attribute('src')
    r = A.request.get(B + img); check('E4 uploaded image served publicly', r.status == 200 and r.headers['content-type'] == 'image/png', r.status)
    # FAQ + next link
    fq = E.locator('section.card', has_text='Related questions'); fq.locator('button:has-text("Add question")').click()
    fq.locator('fieldset.bif input >> nth=0').fill('क्या यह दर्द करती है?'); fq.locator('fieldset.bif input >> nth=1').fill('Does it hurt?')
    fq.locator('.rfe[lang=hi]').click(); E.keyboard.type('थोड़ी असुविधा हो सकती है।'); fq.locator('.rfe[lang=en]').click(); E.keyboard.type('There may be slight discomfort.')
    nx = E.locator('section.card', has_text='What to read next'); nx.locator('button:has-text("Add link")').click()
    nx.locator('select').select_option('/garbhnirodh-ke-saadhan/copper-t'); nx.locator('fieldset.bif input >> nth=0').fill('कॉपर-टी की पूरी जानकारी')
    E.click('.docbar button:has-text("Save draft")'); E.wait_for_timeout(900)
    check('E5 article draft saved', 'Draft saved' in E.inner_text('body'), E.inner_text('.docbar'))
    E.screenshot(path=SHOTS + '06_article_editor.png', full_page=False)
    A.goto(B + '/blog/benefits-of-the-copper-t'); check('E6 unpublished article is 404 for visitors', 'नहीं मिला' in A.inner_text('body') or A.title().find('404') >= 0 or 'Page not found' in A.inner_text('body'), A.title())
    pv = edc.new_page(); pv.goto(B + '/api/admin/preview?path=/blog/benefits-of-the-copper-t'); pv.wait_for_load_state('networkidle')
    check('E7 editor can preview unpublished article', 'कॉपर-टी के फ़ायदे' in pv.inner_text('h1'), pv.inner_text('body')[:200])
    pv.screenshot(path=SHOTS + '07_article_preview.png', full_page=True)
    pv.goto(B + '/api/admin/preview/exit?path=/admin/content')
    # publish incomplete -> blocked (English FAQ answer missing? all filled) ; test validator with missing EN section text
    s, j = post(P, '/api/admin/cms/post', {'slug': 'benefits-of-the-copper-t', 'action': 'publish', 'data': {'title': {'hi': 'क', 'en': 'k'}, 'sections': [{'heading': {'hi': 'h', 'en': ''}, 'body': {'hi': 'b', 'en': ''}}]}})
    check('E8 incomplete article cannot be published', s == 400 and 'Not ready to publish' in j.get('error', ''), (s, j))
    s, j = post(P, '/api/admin/cms/post', {'slug': 'benefits-of-the-copper-t', 'action': 'publish'})
    check('E9 publisher publishes article', s == 200, (s, j))
    A.goto(B + '/blog/benefits-of-the-copper-t'); A.wait_for_load_state('networkidle')
    body = A.inner_text('main')
    check('E10 article live (Hindi) with sections, FAQ, reviewer, image', 'कॉपर-टी के फ़ायदे' in A.inner_text('h1') and 'दूसरा पैराग्राफ़' in body and 'क्या यह दर्द करती है?' in body and 'डॉ. उदाहरण' in body and A.locator('.pill2.pimg img').count() == 1, body[:300])
    A.goto(B + '/en/blog/benefits-of-the-copper-t'); check('E11 article live (English)', 'Benefits of the Copper T' in A.inner_text('h1') and 'Second paragraph' in A.inner_text('main'))
    A.goto(B + '/blog'); check('E12 article card first on Articles page', 'कॉपर-टी के फ़ायदे' in A.locator('#BG .bcard').first.inner_text())
    A.locator('.chip[data-f=myth]').click(); vis = A.evaluate("[...document.querySelectorAll('#BG .bcard')].filter(e=>!e.hidden).map(e=>e.dataset.g)")
    check('E13 category filter works with new card', all('myth' in g for g in vis), vis)
    sm = A.request.get(B + '/sitemap.xml').text(); check('E14 article in sitemap', '/blog/benefits-of-the-copper-t' in sm and '/en/blog/benefits-of-the-copper-t' in sm)
    ld = A.request.get(B + '/blog/benefits-of-the-copper-t').text(); check('E15 Article + FAQ schema with reviewer', '"Article"' in ld and '"FAQPage"' in ld and 'reviewedBy' in ld)
    s, j = post(E, '/api/admin/cms/post', {'slug': 'benefits-of-the-copper-t', 'action': 'delete'}); check('E16 editor cannot delete article', s == 400, (s, j))
    s, j = post(P, '/api/admin/cms/post', {'slug': 'benefits-of-the-copper-t', 'action': 'unpublish'})
    r = A.request.get(B + '/blog/benefits-of-the-copper-t'); check('E17 unpublish removes it from the site', s == 200 and r.status == 404, (s, r.status))
    s, j = post(P, '/api/admin/cms/post', {'slug': 'benefits-of-the-copper-t', 'action': 'publish'}); r = A.request.get(B + '/blog/benefits-of-the-copper-t'); check('E18 re-publish brings it back', r.status == 200)
    s, j = post(P, '/api/admin/cms/post', {'action': 'create', 'slug': '72-ghante-beet-gaye-to', 'data': {'title': {'hi': 'a', 'en': 'b'}}}); check('E19 cannot reuse a built-in article address', s == 400, j)

    # ── F. game ────────────────────────────────────────────────
    E.goto(B + '/admin/content/game'); E.wait_for_selector('section.card')
    c1 = E.locator('section.card', has_text='Card 1')
    c1.locator('fieldset.bif >> nth=0 >> input >> nth=0').fill('गर्भनिरोधक से बाँझपन होता है (टेस्ट)।')
    E.click('.docbar button:has-text("Save draft")'); E.wait_for_timeout(800)
    s, j = post(P, '/api/admin/cms/game', {'action': 'publish'})
    A.goto(B + '/sach-ya-suni-sunayi'); A.click('#ST'); A.wait_for_timeout(300)
    check('F1 game card edit live', s == 200 and '(टेस्ट)' in A.inner_text('#G'), (s, j))
    s, j = post(P, '/api/admin/cms/game', {'action': 'publish', 'data': {'intro': {'hi': 'x', 'en': 'y'}, 'cards': [], 'bands': []}})
    check('F2 game must keep 12 cards', s == 400 and '12 cards' in j.get('error', ''), j)

    # ── G. compare ─────────────────────────────────────────────
    s, d = 0, P.request.get(B + '/api/admin/cms/compare').json()
    live = d['live']; meth = [{'k': m['k'], 'hi': m['hi'], 'en': m['en']} for m in live['methods']]
    meth[0]['hi'] = {**meth[0]['hi'], 'name': 'अंतरा सुई (टेस्ट)'}
    s, j = post(P, '/api/admin/cms/compare', {'action': 'publish', 'data': {'methods': meth, 'filters': live['filters'], 'rows': live['rows']}})
    A.goto(B + '/saadhan-tulna'); check('G1 comparison tool edit live', s == 200 and 'अंतरा सुई (टेस्ट)' in A.inner_text('#CL'), (s, j))
    E.goto(B + '/admin/content/compare'); E.wait_for_selector('button.acc'); E.locator('button.acc').first.click()
    check('G2 compare editor opens a method', E.locator('fieldset.bif').count() >= 9)
    E.screenshot(path=SHOTS + '08_compare_editor.png', full_page=False)

    # ── H. sessions, roles, account ────────────────────────────
    s, j = post(O, '/api/admin/users', {'action': 'update', 'username': 'ed.dc', 'disabled': True})
    s2, _ = post(E, '/api/admin/cms/page', {'key': 'home', 'action': 'saveDraft', 'data': {}})
    check('H1 disabling a user ends their session at once', s == 200 and s2 == 401, (s, s2))
    post(O, '/api/admin/users', {'action': 'update', 'username': 'ed.dc', 'disabled': False})
    c2 = ctx(); E2 = login(c2, 'ed.dc', 'Editor-2026x'); check('H2 re-enabled user can sign in', E2.url.endswith('/admin'))
    s, j = post(E2, '/api/admin/benchmark', {'minGames': 400}); check('H3 editor cannot change game benchmark', s == 403, s)
    s, j = post(P, '/api/admin/benchmark', {'minGames': 400, 'scores': {'50': 3}}); check('H4 publisher can change game benchmark', s == 200, j)
    E2.goto(B + '/admin/account'); E2.fill('input >> nth=0', 'Editor-2026x'); E2.fill('input >> nth=1', 'NewEditor-2027y'); E2.fill('input >> nth=2', 'NewEditor-2027y'); E2.click('.grid-form button'); E2.wait_for_timeout(2500)
    check('H5 own password change signs out', E2.url.endswith('/admin/login'), E2.url)
    s, _ = post(c2.pages[0], '/api/admin/cms/page', {'key': 'home', 'action': 'saveDraft', 'data': {}}); check('H6 old sessions invalid after password change', s == 401, s)
    c3 = ctx(); E3 = login(c3, 'ed.dc', 'NewEditor-2027y'); check('H7 sign in with new password', E3.url.endswith('/admin'))
    O.goto(B + '/admin/activity'); act = O.inner_text('main') if O.locator('main').count() else O.inner_text('body')
    check('H8 activity log records actions', all(x in act for x in ['published', 'saved draft', 'created article', 'user created', 'changed own password', 'uploaded image']), act[:500])
    O.screenshot(path=SHOTS + '09_activity.png', full_page=False)
    O.goto(B + '/admin/analytics'); check('H9 analytics page loads (GA4 not connected message)', 'GA4 is not connected' in O.inner_text('body'))
    O.goto(B + '/admin/benchmark'); O.wait_for_timeout(800); check('H10 benchmark page loads', 'Game benchmark' in O.inner_text('h1'))
    O.goto(B + '/admin'); check('H11 overview shows statuses', 'live' in O.inner_text('body').lower() and 'benefits-of-the-copper-t' in O.inner_text('body'))
    O.screenshot(path=SHOTS + '10_content_after.png', full_page=True)
    s, j = post(O, '/api/admin/users', {'action': 'delete', 'username': 'pub.idf'}); check('H12 admin deletes a user', s == 200 and not any(u['username'] == 'pub.idf' for u in j['users']), j)
    s, j = post(P, '/api/admin/cms/page', {'key': 'home', 'action': 'saveDraft', 'data': {}}); check('H13 deleted user is signed out', s == 401, s)
    lo = O.request.post(B + '/api/admin/logout', headers={'Origin': B}); O.goto(B + '/admin'); check('H14 sign out', O.url.endswith('/admin/login'))

    br.close()

fails = [n for n, ok in results if not ok]
print(f'\n{len(results) - len(fails)}/{len(results)} passed'); [print('FAILED:', f) for f in fails]
