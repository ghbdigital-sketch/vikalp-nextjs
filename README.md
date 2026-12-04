# Vikalp Phase II website — Next.js

> **Developer: start with `DEVELOPER_NOTES.md`** (VPS deployment, architecture, admin/CMS, consent, analytics, testing, open items).
> **Editors (IDF / D'Curators): `CMS_USER_GUIDE.md`.**

Frontend, CMS and admin backend for the Vikalp website (Ipas Development Foundation), built from the IDF-reviewed HTML prototype v10.

- **Next.js 15.5 (App Router) + React 19**, TypeScript, Node 20+ (22 recommended).
- 27 pages × 2 languages (Hindi at `/…`, English at `/en/…`), statically generated; CMS edits go live on publish without a rebuild.
- **Admin panel `/admin`:** CMS for every page (Hindi + English side by side), new articles, myth game, comparison tool; draft → preview → publish, history and revert, activity log; users with roles (editor / publisher / admin); GA4 tool-funnel dashboard; game benchmark.
- DPDP cookie banner + settings panel; GTM loads only after consent.
- No database: all admin data lives in one folder (`DATA_DIR`). Back it up.
- Hosting: **Hostinger KVM 2 VPS** with PM2 + Nginx (files in `deploy/`).

## Run locally
```bash
npm install
cp .env.example .env.local      # set ADMIN_PASSWORD, ADMIN_SESSION_SECRET, DATA_DIR=./storage
npm run dev                     # http://localhost:3000 · /admin → user "admin" + ADMIN_PASSWORD
```

## Deploy
See `DEVELOPER_NOTES.md` §3: Ubuntu + Node 22 + PM2 (one instance) + Nginx + certbot, env file in `/var/www/vikalp/shared`, `DATA_DIR=/var/lib/vikalp`, `deploy/deploy.sh`, daily `deploy/backup.sh`.

## Folders
`app/` routes (site, admin, APIs) · `components/` UI · `lib/` content, CMS, auth, analytics · `content/` approved pages and tool data · `public/assets/` CSS, fonts, images, page script · `deploy/` server files · `analytics/` GTM/GA4 · `qa/` tests · `scripts/` content import and CMS ID stamping.

## Open items
See `DEVELOPER_NOTES.md` §10–12: IDF approval of the privacy policy and cookie banner (placeholders can be filled in through the CMS), WhatsApp chatbot decision, GA4 custom dimensions before launch.
