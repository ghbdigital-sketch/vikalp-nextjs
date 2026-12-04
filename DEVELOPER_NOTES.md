# Vikalp website: developer handover note

**Project:** Vikalp Phase II website for Ipas Development Foundation (IDF)
**Agency:** D'Curators (Global Honey Bee Digital)
**Version:** 3.0 · 2 December 2026
**Hosting:** Hostinger KVM 2 VPS (Ubuntu), Node.js behind Nginx
**Read with:** `README.md` (short overview), `analytics/README.md` (GTM/GA4 setup), `CMS_USER_GUIDE.md` (for IDF and D'Curators editors)

This note covers everything you need to deploy, run and maintain the site: what is built, how it works, how to set up the VPS, the admin panel and CMS, what was tested, and what is still open.

---

## 1. What you are getting

| Part | Status |
|---|---|
| Public website: 27 pages × Hindi + English = 54 URLs | Built. Pixel-matched to the approved HTML prototype v10 |
| Comparison tool and myth game | Built as React components; content editable in the CMS |
| Tool analytics (GTM → GA4) per the analytics spec; 30s/60s time on page per the Phase II SOW | Built |
| Cookie banner + settings panel (DPDP) and privacy policy page, from privacy policy draft v2 | Built. **Copy and placeholders pending IDF** |
| **Admin panel `/admin`** | Built |
| — CMS: every page's text (Hindi + English side by side), SEO titles/descriptions, video links, FAQs (add/hide), blog cards, new articles with images, myth game cards, comparison tool | Built |
| — Draft → preview → publish workflow, version history with revert, activity log | Built |
| — Named users with roles (editor, publisher, admin) | Built |
| — Analytics dashboard (GA4 Data API), game benchmark | Built |
| WhatsApp chatbot widget | Not in the v10 design. See section 11 |

**Stack:** Next.js 15.5 (App Router), React 19, TypeScript, Node 20+ (22 recommended). **No database**: content edits, users, images and logs are files in one data folder (`DATA_DIR`). Dependencies: `next`, `react`, `react-dom`, `cheerio`, `@google-analytics/data`, `server-only`.

**Staging note:** `https://ghbdigital-sketch.github.io/vikalp-updated/` is GitHub Pages, which only serves static files. It can host the HTML prototype, but **not this app** (no server, so no admin, CMS, preview or API). Stage the Next.js app on the VPS instead (section 3.8).

---

## 2. Run it locally

```bash
npm install
cp .env.example .env.local     # set ADMIN_PASSWORD, ADMIN_SESSION_SECRET, DATA_DIR=./storage
npm run dev                    # http://localhost:3000 · admin at /admin (user "admin" + ADMIN_PASSWORD)
npm run build && npm start     # production check: must end with "Generating static pages (65/65)"
```

`storage/` (local data folder) is git-ignored. Never commit it.

---

## 3. Deploy on the Hostinger KVM 2 VPS

KVM 2 (2 vCPU, 8 GB RAM, NVMe) is comfortably sized: the site is mostly pre-rendered HTML, and builds take about a minute.

### 3.1 Server basics (Ubuntu 24.04)
```bash
# as root
adduser --disabled-password --gecos "" vikalp
apt update && apt -y upgrade && apt -y install nginx git ufw
curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && apt -y install nodejs
npm i -g pm2
ufw allow OpenSSH && ufw allow 'Nginx Full' && ufw --force enable
mkdir -p /var/www/vikalp/{releases,shared} /var/lib/vikalp /var/log/vikalp /var/backups/vikalp
chown -R vikalp:vikalp /var/www/vikalp /var/lib/vikalp /var/log/vikalp
chmod 700 /var/lib/vikalp
```
Also: SSH key login only (`PasswordAuthentication no`), unattended security upgrades (`apt -y install unattended-upgrades`), and set the server timezone to Asia/Kolkata (`timedatectl set-timezone Asia/Kolkata`).

### 3.2 Environment file
Create `/var/www/vikalp/shared/.env.production.local` (owner `vikalp`, mode 600). `deploy.sh` copies it into each release. Next.js reads it at **build and run time**.

| Variable | Required | Value |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | Yes | Live URL, no trailing slash, e.g. `https://humaravikalp.org` |
| `NEXT_PUBLIC_GTM_ID` | Yes | `GTM-XXXXXXX` |
| `NEXT_PUBLIC_GA4_MEASUREMENT_ID` | No | Only if GTM is not used |
| `NEXT_PUBLIC_NOINDEX` | Staging only | `1` blocks search engines |
| `DATA_DIR` | Yes | `/var/lib/vikalp` (outside the code; backed up) |
| `ADMIN_USERNAME` | No | Server owner login name, default `admin` |
| `ADMIN_PASSWORD` | Yes | Long random password (16+ characters) for the owner login |
| `ADMIN_ENV_LOGIN` | No | `off` disables the owner login once named admins exist |
| `ADMIN_SESSION_SECRET` | Yes | `openssl rand -hex 32` |
| `GA4_PROPERTY_ID`, `GA4_SERVICE_ACCOUNT_JSON` | For analytics | See `analytics/README.md` |

`NEXT_PUBLIC_*` values are baked in at build time, so **rebuild after changing them** (`deploy.sh` does this).

### 3.3 First deploy
```bash
su - vikalp
ssh-keygen -t ed25519      # add the public key as a read-only deploy key on the Git repo
REPO=git@github.com:YOUR-ORG/vikalp-website.git bash -c "$(cat /path/to/repo/deploy/deploy.sh)"
#   or: clone once to /var/www/vikalp/current and run deploy/deploy.sh from there afterwards
pm2 startup systemd -u vikalp --hp /home/vikalp   # run the printed command as root, then:
pm2 save
```
`deploy/deploy.sh` clones a fresh release, copies the env file, runs `npm ci` and `npm run build`, switches the `current` symlink, reloads PM2, and keeps the last 5 releases. Rolling back means pointing `current` at the previous release and running `pm2 reload vikalp`.

**PM2:** `deploy/ecosystem.config.cjs` runs **one instance in fork mode**. Do not switch to cluster mode: the CMS serialises file writes and throttles logins inside one process.

### 3.4 Nginx and SSL
```bash
cp deploy/nginx-vikalp.conf /etc/nginx/sites-available/vikalp    # edit the domain
ln -s /etc/nginx/sites-available/vikalp /etc/nginx/sites-enabled/ && rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx
apt -y install certbot python3-certbot-nginx && certbot --nginx -d humaravikalp.org -d www.humaravikalp.org
```
The config proxies to `127.0.0.1:3000`, allows 5 MB uploads (the app limit is 2 MB), redirects `www` to the bare domain, and long-caches `/_next/static`. Optionally restrict `/admin` to office IPs (commented example in the file).

### 3.5 Backups (important)
Everything editors do lives in `DATA_DIR`. **The code can be redeployed at any time; `DATA_DIR` cannot be recreated.**
```bash
crontab -e   # as root
15 2 * * *  /var/www/vikalp/current/deploy/backup.sh
```
This keeps 30 daily archives in `/var/backups/vikalp`. Also copy them **off the server** (rclone to Google Drive or S3; example line in the script) and enable Hostinger VPS snapshots. Test a restore once: untar into a temporary folder, point a local `DATA_DIR` at it, and run the site.

### 3.6 First-deploy checks
1. `/`, `/en`, `/saadhan-tulna`, `/sach-ya-suni-sunayi` load; the language toggle keeps you on the same page.
2. `/admin` → sign in as `admin` with `ADMIN_PASSWORD` → **Users** → create named accounts for IDF and D'Curators. Then consider `ADMIN_ENV_LOGIN=off`.
3. Make a small edit on a page, publish it, check it live, then use **History → Load original approved content** and publish to undo.
4. Run `deploy.sh` again and confirm the edit survived. Published edits are rendered into the static pages at build time from `DATA_DIR`.
5. `/sitemap.xml` and `/robots.txt` show the live domain. `/privacy-policy.html` redirects to `/privacy-policy`.
6. The cookie banner appears on first visit; "Cookie settings" in the footer reopens it.
7. `curl -I https://domain/` shows `x-nextjs-cache: HIT` on public pages.

### 3.7 Monitoring
`pm2 logs vikalp`, `pm2 monit`. Add an uptime check (UptimeRobot or similar) on `/` and `/api/game-benchmark`. Logs live in `/var/log/vikalp`; add logrotate (`pm2 install pm2-logrotate`).

### 3.8 Staging on the same VPS
Run a second copy on port 3001 with its own env file (`NEXT_PUBLIC_NOINDEX=1`, its **own `DATA_DIR`**, e.g. `/var/lib/vikalp-staging`, and its own `ADMIN_SESSION_SECRET`). Put it behind `staging.<domain>` with basic auth (commented block in `nginx-vikalp.conf`). Never point staging at the live `DATA_DIR`.

---

## 4. How the site is put together

### 4.1 Folder map
```
app/(hi)/[[...slug]]/page.tsx       Hindi routes (+ CMS articles /blog/<slug>)
app/(en)/en/[[...slug]]/page.tsx    English routes
app/(admin)/admin/login             sign-in
app/(admin)/admin/(panel)/…         admin panel: content, editors, analytics, benchmark, activity, users, account
app/api/admin/…                     admin APIs (all role-checked)
app/api/game-benchmark              public: "better than X% of players"
app/media/[file]                    public: images uploaded in the CMS
app/sitemap.ts, app/robots.ts
middleware.ts                       blocks /admin and /api/admin without a valid session

components/Chrome.tsx               header, menus, helpline box, footer, sticky call bar
components/SitePage.tsx             page shell, CMS articles, preview bar
components/routes.tsx               shared route logic (live vs preview)
components/tools/*.tsx              comparison tool, myth game (data comes from the server)
components/ConsentAndAnalytics.tsx  cookie banner/panel, GTM loader, engagement timer

lib/content.ts      renders pages: base HTML + published CMS edits → one language
lib/cms/model.ts    content model: page edits, articles (template), game, compare
lib/cms/store.ts    file store (draft / published / history), activity log
lib/cms/actions.ts  validation, publish/revert/unpublish, cache refresh
lib/cms/sanitize.ts HTML whitelist for everything editors type
lib/users.ts        users, roles, scrypt passwords
lib/auth.ts         signed session cookie
lib/session.ts      current user + role guard for routes
lib/nav.ts          header/footer menu structure (code, not CMS)
lib/analytics.ts, lib/ga4.ts, lib/benchmark.ts

content/pages/*.html        approved page bodies (both languages) with CMS IDs (data-k / data-l / data-q)
content/pages.json          routes, titles, descriptions, JSON-LD
content/game-data.json, compare-data.json   original tool data (CMS edits override these)
content/templates/          article hero illustration
public/assets/…             CSS, fonts, images, vikalp.js
scripts/import_prototype.py  rebuilds content/ from a new prototype version
scripts/stamp-cms-ids.mjs    adds CMS IDs to content/pages/*.html (run after any change there)
deploy/                     PM2, Nginx, deploy and backup scripts
analytics/                  GTM import file + GA4 guide
qa/                         visual-match, responsiveness and CMS end-to-end tests
```

### 4.2 How a page is rendered
1. Start from the approved bilingual body in `content/pages/<key>.html`.
2. Apply the **published** CMS edits for that page (`DATA_DIR/cms/page__<key>.json`): replaced text, link addresses, hidden items and added FAQs. On the Articles page, cards for published CMS articles are inserted first.
3. Strip the other language and localise internal links (`/en/…` for English).
4. Set metadata (CMS SEO title/description if set), hreflang and canonical; rebuild FAQ JSON-LD from the questions actually on the page.

Pages are pre-rendered at build (SSG). Publishing calls `revalidatePath()` for the affected URLs, so edits go live within seconds without a rebuild. A rebuild reads `DATA_DIR`, so published edits are always included.

### 4.3 Languages
Hindi at `/…`, English at `/en/…`. Both are in every source file as `<span class="hi" lang="hi">…</span><span class="en" lang="en">…</span>`. Editors always edit both together.

### 4.4 Page interactions (`public/assets/js/vikalp.js`)
FAQ accordions and search, myth cards, tabs, safe-days widget, reading progress, read-aloud, journey widget, feedback, scroll reveal, dark mode, mobile menu. It is the prototype script with language taken from `<html lang>` and init via `window.onVkReady`. Links inside page bodies are plain `<a>` (full page loads), which is intended.

### 4.5 CSS
`vikalp.css` is the approved stylesheet, untouched. Fixes go in `site-fixes.css`; cookie banner, privacy page, CMS article and preview-bar styles are in `consent.css`; admin styles are in `admin.css`.

### 4.6 SEO
Per page and per language: title, description, canonical, hreflang (hi-IN, en-IN, x-default), Open Graph and JSON-LD. CMS articles get Article schema (with `reviewedBy` when filled in) and FAQPage schema. `/sitemap.xml` includes published articles and refreshes on publish. `/robots.txt` blocks `/admin` and `/api/`. 301 redirects: `/x/index.html` and `/x.html` → `/x`.

---

## 5. Admin panel and CMS

### 5.1 Screens
| Path | Who | What |
|---|---|---|
| `/admin` | all | **Content**: every page with its status (original / N edits live / draft waiting), articles, tools |
| `/admin/content/page/<key>` | all | Page editor: **Text** (every block, Hindi + English side by side, search, "only changed"), **Search (SEO)**, **Video & external links**, **FAQs** (hide / add after) or **Article cards** (hide) |
| `/admin/content/article/new`, `/<slug>` | all (delete/unpublish: publisher+) | Article editor: title, category, date, medical reviewer, top image, short answer, sections (rich text: bold, italic, links, lists, sub-headings), related questions, "read next" links, SEO |
| `/admin/content/game` | all | 12 myth cards (statement, answer, explanation, card ID), intro, result messages |
| `/admin/content/compare` | all | Every method's table text, filter buttons, row labels |
| `/admin/analytics` | all | Tool funnels, myth awareness, time on page (GA4) |
| `/admin/benchmark` | view: all; change: publisher+ | "Better than X% of players" |
| `/admin/activity` | all | Who did what (last 500 entries) |
| `/admin/users` | admin | Add, change role, reset password, disable, delete |
| `/admin/account` | all | Own role and permissions; change own password |

### 5.2 Workflow
**Edit → Save draft → Preview → Publish.**
- A draft is never visible to visitors.
- **Preview** (Hindi or English) turns on Next.js *draft mode* for that browser and opens the real page with the draft and a yellow "Preview" bar. Preview only works with a valid admin session, so a disabled user cannot keep previewing.
- **Publish** (publisher or admin) asks for an optional note, makes the draft live, refreshes the affected URLs, and keeps the replaced version in **History** (last 30 per document).
- **History → Load into draft** brings back any earlier version, and **Load original approved content** restores the approved text. Both land in the draft, so they can be previewed before publishing.
- Articles also have **Unpublish** (off the site, kept as draft) and **Delete** (permanent).
- The editor warns before leaving with unsaved changes.

### 5.3 Roles
| | editor | publisher | admin |
|---|:-:|:-:|:-:|
| Edit everything, save drafts, preview | ✓ | ✓ | ✓ |
| View analytics, activity, benchmark | ✓ | ✓ | ✓ |
| Publish, revert, unpublish/delete articles, change benchmark | | ✓ | ✓ |
| Manage users | | | ✓ |

Suggested set-up: D'Curators team as editors or publishers, IDF reviewers as publishers (IDF validates before publishing, as the contract says), one or two admins on each side.

**Server owner login** (`ADMIN_USERNAME` / `ADMIN_PASSWORD`, role admin) exists for day one and recovery. It cannot be edited from the UI. Once named admins exist, either keep it as a sealed break-glass password or set `ADMIN_ENV_LOGIN=off`. The UI refuses changes that would leave no active admin when it is off.

### 5.4 What editors can and cannot change
**Can:** every text block on every page in both languages; SEO title and description per page; video and external link addresses; hide or add FAQ items; hide article cards; new articles (unlimited) with one image each; all myth game text, answers and card IDs (always 12 cards); all comparison tool text.

**Cannot (developer changes, by design):**
- page layout and sections;
- adding new built-in pages;
- header and footer menus (`lib/nav.ts`);
- images and illustrations inside existing pages;
- the helpline number site-wide (it appears in many blocks and in the header, footer and help box; it can be changed block by block, but a full change is a code change);
- the number of game cards;
- comparison methods (adding or removing).

Article text uses a sanitised subset of HTML: no scripts, iframes, embeds, inline styles or classes.

### 5.5 Storage (`DATA_DIR`)
```
DATA_DIR/
  cms/page__<key>.json     page edits: { published, draft, history[] }
  cms/post__<slug>.json    articles
  cms/game.json, cms/compare.json
  cms/activity.log         JSON lines, append-only
  users.json               users (scrypt hashes, mode 600)
  media/<hash>.jpg|png|webp  uploaded images (served at /media/…)
  game-benchmark.json
```
Writes are atomic (temp file + rename) and serialised. Page edits are stored as **overrides keyed by stable IDs**, so the approved base HTML is never modified.

### 5.6 IMPORTANT: CMS IDs in `content/pages/*.html`
Every editable text pair carries `data-k="bN"`, external links carry `data-l="lN"`, FAQ items and blog cards carry `data-q="qN"` / `"cN"`. **CMS edits are attached to these IDs.**
- Never renumber or remove IDs on existing content. Edits attached to a removed ID silently stop applying, and the editor no longer shows them.
- After adding or changing markup in `content/pages/`, run `node scripts/stamp-cms-ids.mjs`. It keeps existing IDs and numbers new elements.
- If you replace a page's approved text in code, the editor will show the new base text. Any published CMS edit for that block still overrides it. Check `/admin/content/page/<key>` with "Only changed" before deploying.
- If IDF ships a new prototype, run `scripts/import_prototype.py` and then the stamper on a branch, and diff the IDs before merging.

### 5.7 Security
- **Passwords:** scrypt (N=16384) with a per-user salt. Minimum 10 characters, letters and numbers.
- **Session:** HMAC-signed, httpOnly, SameSite=Strict, Secure cookie, valid 12 hours. Each session carries a password version, so a password change, disable or delete signs that user out everywhere at once.
- **Every admin API** re-checks the user and role on each request (`lib/session.ts`) and rejects cross-site POSTs (Origin check).
- **Login throttle:** 8 failed attempts per 10 minutes per IP (in-process). For stronger protection, add Nginx `limit_req` on `/api/admin/login` or fail2ban.
- **Editor input:** all of it is whitelisted by `lib/cms/sanitize.ts` (tested against script, `onerror`, `javascript:` and `onclick` injection).
- **Uploads:** JPG, PNG or WebP only, checked by file signature (not extension), 2 MB maximum, random file names, served with `nosniff`.
- `/admin` is `noindex`; robots.txt blocks `/admin` and `/api/`.
- Every sign-in and change is recorded in the activity log.

### 5.8 Troubleshooting
| Symptom | Cause / fix |
|---|---|
| Published edit not visible | Hard-refresh. Check `pm2 logs vikalp` for revalidation errors. A redeploy always rebuilds from `DATA_DIR` |
| Edits gone after deploy | `DATA_DIR` not set in `.env.production.local`, or pointing inside the release folder |
| "Your session has ended" on every save | `ADMIN_SESSION_SECRET` changed (signs everyone out), or the user was disabled or their password changed |
| Everyone locked out | Sign in with the owner login (`ADMIN_ENV_LOGIN` must not be `off`); or edit `DATA_DIR/users.json` on the server |
| Upload fails at Nginx | `client_max_body_size` missing |
| Preview shows live content | The draft was not saved first; Preview shows the saved draft |

---

## 6. Cookie consent (DPDP)
Unchanged from v2.1. Categories: Essential (always on), Analytics, Advertising, Media. GTM loads only if Analytics or Advertising is allowed, and Consent Mode v2 carries the choice. A `vk_consent` dataLayer event gates Meta Pixel and Google Ads in GTM (trigger "Consent - Advertising granted"). Copy is in `components/ConsentAndAnalytics.tsx`, taken from privacy policy draft v2 and **pending IDF approval**. Bump `CONSENT_VERSION` in `lib/analytics.ts` when the policy changes materially. Media is reserved for YouTube embeds: videos currently link out.

## 7. Analytics
See `analytics/README.md`. Tool events per the D'Curators analytics spec, `page_engaged_30s` / `page_engaged_60s`, the GTM import file, 14 GA4 custom dimensions (**create them before launch**), and the Data API service account for `/admin/analytics`.

---

## 8. What was tested (2 December 2026)

| Test | Result |
|---|---|
| Production build | 65 routes generated; type-check clean |
| **Visual match with prototype v10** (all pages, Hindi + English, 1280 and 390 px; re-run after the CMS was added, with an empty data folder) | Same page heights everywhere; max difference 0.07% of pixels (anti-aliasing of two arrow symbols and nav text) |
| **Responsiveness** (54 URLs × 21 screen sizes, 320–1920 px) | No horizontal scroll or off-screen content; header bug at 421–437 px fixed |
| **Admin + CMS end-to-end** (`qa/cms_e2e_test.py`, real browser, three roles) | **75/75 checks passed.** Covers: sign-in and redirects; wrong password; cross-site block; user create, validation, duplicates; owner protection; editor limits (no publish, no users, no delete, no benchmark); text edits in both languages; SEO title; video link; FAQ add and hide; blog card hide; save draft; preview vs live; publish; English page and FAQ schema; revert to original; load earlier version; discard; sanitiser (script, onerror, javascript:, onclick); empty text rejected; article create, image upload (non-image rejected), preview, incomplete publish blocked, publish, English version, Articles-page card and filter, sitemap, Article/FAQ schema, unpublish (404), republish, reserved address; game edit live, 12-card rule; comparison edit live; disable user (session ends at once); password change (old sessions end); delete user; activity log; analytics and benchmark pages; sign out |
| Persistence | Published edits survive a full rebuild and restart and are served from the static cache (`x-nextjs-cache: HIT`) |
| Admin on tablet (820 px) and phone (390 px) | All admin screens usable, no horizontal scroll |
| Bugs found and fixed during testing | "Leave site?" warning after creating an article; first paragraph of article sections not wrapped; article "read next" links inheriting the wrong style; video links shown as "▶" in the links tab; admin menu stacking on phones |
| **Not tested:** dashboard against a live GA4 property; GTM import; the VPS itself | Test once credentials and server exist |

Re-run (Python 3 + Playwright):
```bash
PROTO=/path/to/Vikalp_Website_v10 SITE=http://localhost:3000 python3 qa/compare_with_prototype.py 1280,768,390
SITE=http://localhost:3000 python3 qa/responsive_check.py
DATA_DIR=/tmp/vk-test npm start &   # EMPTY data folder: the CMS test creates users and content
OWNER_PASS=<ADMIN_PASSWORD> SITE=http://localhost:3000 python3 qa/cms_e2e_test.py
```

---

## 9. Differences from the HTML prototype (intentional)
1. One language per URL; the toggle links to the same page in the other language.
2. The prototype's `lockHeights` is disabled (not needed with one language per URL).
3. "Better than X% of players" uses real data; the line is hidden below the threshold or when X = 0.
4. Footer: "Cookie settings" link; cookie banner and panel added.
5. Privacy policy rebuilt from draft v2 (yellow placeholders until IDF fills them).
6. Header fix at 421–437 px.
7. Myth quiz confetti on article pages now fires (a scoping bug in the prototype).
8. CMS IDs (`data-k`, `data-l`, `data-q`) added to the page sources; they are stripped from the public HTML.

## 10. Content placeholders (IDF to supply)
- **Privacy policy:** date, IDF registered address, privacy and grievance emails, grievance officer, retention periods, CRM/SMS provider, hosting provider (Hostinger), IDF's legal name and Hindi spelling. These can now be filled in through the CMS: **Content → Privacy policy → Text**.
- **Cookie banner copy:** approval.
- **Video links:** swap the channel links for individual videos via each page's **Video & external links** tab.

## 11. Open items
- **WhatsApp chatbot (Phase I contract):** confirm with IDF whether it carries into the new site. If yes, add the vendor's snippet in `components/SitePage.tsx`, loaded only after consent if it sets cookies.
- **Cookie banner and privacy policy:** IDF approval.
- **GA4 / GTM:** create custom dimensions before launch; import and test the GTM container.

## 12. Go-live checklist
- [ ] VPS set up (section 3); env file complete; `DATA_DIR=/var/lib/vikalp`
- [ ] Deployed; first-deploy checks passed (3.6)
- [ ] Named admin, publisher and editor accounts created; owner password stored safely (or owner login off)
- [ ] Daily backup cron + off-server copy + VPS snapshots; one restore tested
- [ ] IDF approves privacy policy and banner; placeholders filled in via the CMS
- [ ] GA4 custom dimensions created; GTM imported, Advertising tags on the consent trigger, published
- [ ] Sitemap submitted in Search Console; redirects from any old Phase I URLs
- [ ] Uptime monitor on `/`
- [ ] IDF and D'Curators editors given `CMS_USER_GUIDE.md`

## 13. Maintenance (AMC, 6 months)
- **Monthly:** `npm outdated`; apply Next.js 15.5.x patches promptly (security); `apt upgrade`; check backups exist off-server; import the game benchmark; review `/admin/activity` and users (disable leavers).
- **After any code change to `content/pages/`:** run `scripts/stamp-cms-ids.mjs`, then the QA scripts.
- **Before upgrading Next.js majors:** test preview/draft mode, `revalidatePath`, and the CMS test suite.
