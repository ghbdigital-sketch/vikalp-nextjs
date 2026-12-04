# Analytics setup: GTM → GA4 → admin dashboard

Implements *"Vikalp Phase II · Analytics for the two interactive tools"* (D'Curators, final, 7 Nov 2026).

## 1. What the site sends

All events go to `window.dataLayer`. Code: `lib/analytics.ts`, `components/tools/*.tsx`, `components/ConsentAndAnalytics.tsx`.

| Event | Comparison tool (`tool_name = compare_tool`) | Myth game (`tool_name = myth_game`) |
|---|---|---|
| `tool_view` | tool half visible, once per page view · `page` | game half visible, once per page view · `placement` = `home_strip` or `game_page` |
| `tool_start` | first filter chip or method card tap, once per page view · `filter` (`all`, `sti_protection`, `hormonal`, `non_hormonal`, `regular_use`, `at_time_of_sex`, `used_by_women`, `used_by_men`) | "Start" tapped. Also fires on "Restart" / "Play again", since each is a new game |
| `method_select` | a method card is added · `method`, `slot` (1 or 2) | – |
| `card_answer` | – | each card answered · `card_no` (1–12), `card_id`, `answer` (`sach`/`suni`), `is_correct` (`true`/`false`) |
| `tool_complete` | "Compare" tapped, table shown · `method_pair` (alphabetical, e.g. `antara_vs_mala`) | result screen shown · `score` (0–100), `score_band` (`fact_expert`, `well_informed`, `good_learner`) |
| `result_action` | `action` = `pdf_download`, `new_selection`, `method_page`, `helpline_tap` | `action` = `myths_page`, `safe_days_page`, `compare_tool`, `helpline_tap`, `play_again` |

**Time on page (Phase II SOW: "how many users have spent more than 30 or 60 seconds on a particular page").** Every page fires `page_engaged_30s` and `page_engaged_60s` (param `page_path`) once per page view, counting only time the tab is visible. The dashboard shows users reaching 30s and 60s per page against page views. These use GA4's built-in `pagePath`, so no extra custom dimension is needed.

`helpline_tap` = any tap on a `tel:` link (header, sticky bar, helpline box, result links) while that tool's result is on screen.

**Card IDs** (only these change if IDF changes the cards; set in `scripts/import_prototype.py`):
`infertility, iucd_moves, single_intercourse, chhaya_hormone_free, antara_5_years, ec_abortion, condom_dual_protection, pills_stomach_ulcers, iucd_fertility_returns, safe_days_reliable, free_at_govt, mala_n_weight`

**Consent (DPDP, privacy policy draft v2).** Four categories: Essential (always on), Analytics, Advertising, Media. GTM loads only once Analytics or Advertising is allowed, and Google Consent Mode v2 passes the exact choice to every Google tag. Tool and time-on-page events need Analytics; events raised before the visitor chooses wait in memory and are sent only if Analytics is allowed, so a visitor who accepts halfway through a tool still produces a complete funnel. Every choice also pushes `vk_consent` with `consent_analytics`, `consent_ads`, `consent_media` (`granted`/`denied`). The GTM file includes a trigger **"Consent - Advertising granted"**: fire Meta Pixel and Google Ads tags on that trigger only. "Cookie settings" in the footer and in the privacy policy reopens the panel; turning a category off deletes its cookies (`_ga*`, or `_fbp`/`_fbc`/`_gcl*`).

No personal data is sent. Nothing typed on the site (e.g. FAQ search) is tracked.

## 2. Google Tag Manager

1. GTM → Admin → **Import container** → `analytics/gtm-container.json` → choose *Merge* (or *Overwrite* for a new container).
2. Open the variable **GA4 Measurement ID** and replace `G-XXXXXXXXXX` with the real ID.
3. **Preview** with Tag Assistant on the live/staging site, accept the banner, use both tools, and check each event and its parameters arrive. Then **Publish**.
4. Put the container ID in `NEXT_PUBLIC_GTM_ID`.

If the import fails (GTM occasionally changes its export format), create the same thing by hand: a Data Layer Variable per parameter listed above, a Custom Event trigger matching `^(tool_view|tool_start|method_select|card_answer|tool_complete|result_action)$`, one Google tag (Initialization – All Pages) and one GA4 Event tag with event name `{{Event}}` and the parameters mapped to their variables.

*No GTM?* Leave `NEXT_PUBLIC_GTM_ID` empty and set `NEXT_PUBLIC_GA4_MEASUREMENT_ID`; the site sends the same events through gtag.js.

## 3. GA4 custom dimensions (required for the dashboard)

GA4 → Admin → Custom definitions → **Create custom dimension**, scope **Event**, for each parameter name (dimension name can match):

`tool_name, page, placement, filter, method, slot, method_pair, action, card_no, card_id, answer, is_correct, score, score_band`

(14 of GA4's 50 event-scoped slots.) They only collect data from the moment they are created, so create them **before launch**.

## 4. Connect the admin dashboard (GA4 Data API)

1. Google Cloud console → create (or pick) a project → enable **Google Analytics Data API**.
2. IAM → Service accounts → create one → Keys → *Add key* → JSON. Download it.
3. GA4 → Admin → Property access management → add the service account's email as **Viewer**.
4. Hosting env vars:
   - `GA4_PROPERTY_ID` – the numeric property ID (GA4 → Admin → Property details), not the `G-` ID.
   - `GA4_SERVICE_ACCOUNT_JSON` – the key file contents on one line, or base64 of it (`base64 -w0 key.json`).

`/admin/analytics` then shows, per month: impressions, start rate, completion rate, step-by-step funnel with the biggest drop-off flagged, result-screen actions, most-compared pairs and most-chosen methods (compare), score spread, where the game was seen, and the **myth awareness** table (correct-answer rate per card, plus the last 6 months).

## 5. Monthly routine: "better than X% of players"

`/admin/benchmark` (publisher or admin) → pick the date range → **Import and save**. This pulls the score spread of completed games from GA4 into `DATA_DIR/game-benchmark.json`. The game reads it from `/api/game-benchmark` (cached 5 minutes). The line stays hidden until the threshold (default 500 games) is reached, and is never shown as "better than 0%". Numbers can also be typed in by hand.
