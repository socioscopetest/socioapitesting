# QA: Google News Business browser extraction

## Scope
This is a browser-only proof of concept. It does not use Apify, write to Supabase, or alter Daily Digest / production UI.

## Live source inspected
- Page: https://news.google.com/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNRGx6TVdZU0FtbGtHZ0pKUkNnQVAB?hl=id&gl=ID&ceid=ID%3Aid
- Google News page title observed: `Google Berita - Bisnis - Terbaru`
- Main heading observed: `Bisnis`
- Browser session inspected the rendered DOM, not an RSS feed or a third-party flat article dataset.

## Observed native structure
The rendered Business page contains native story-cluster containers:
- `.W8yrY`: one Google News story cluster/card
- `.IBr9hb`: lead article inside a cluster
- `.UwIKyb`: related article/perspective entries in that same cluster
- `a.gPFEn`: visible article title and Google News article link
- `.vr1PYe`: publisher name
- `time[datetime]`: publication timestamp where available
- `a.jKHa4e`: Google News "Lihat judul & perspektif lainnya" link for the cluster

The page does not expose a separate taxonomy label for each cluster in the observed DOM. Its visible lead story is the cluster's representative headline; related coverage is grouped beneath it. Do not relabel that headline as an official Google topic/category name.

## Live QA extraction result
Three browser page loads in the same QA session produced the same rendered identity and counts:
| Load | Page title / heading | Native clusters | Articles |
|---|---|---:|---:|
| 1 | Google Berita - Bisnis Terbaru / Bisnis | 64 | 255 |
| 2 | Google Berita - Bisnis Terbaru / Bisnis | 64 | 255 |
| 3 | Google Berita - Bisnis Terbaru / Bisnis | 64 | 255 |

- 0 article URLs failed the expected `https://news.google.com/read/` host/path check after using the browser-resolved `anchor.href`.
- The first cluster contained one lead story and three related articles; its "more coverage" link resolved to a Google News `/stories/` page.
- The second cluster also contained one lead story and three related articles.
- The first two lead headlines and their four-article membership were unchanged across the three observed loads.

Example first cluster:
- Lead: "Bitcoin anjlok 16% ke level terendah sejak Januari 2024 akibat kekhawatiran kuantum" — Investing.com Indonesia
- Related: Kompas.com, KONTAN, Bareksa.com
- Google News "more coverage" link preserved separately.

## Display contract update
Each card exposes:
- `lead`: the lead article as a convenient featured-item reference.
- `articles`: a maximum of **three automatically populated entries**: **#1** lead article, **#2** first related article, and **#3** second related article, preserving Google DOM order.
- `articleCount`: count of automatic entries (maximum 3).
- `manualArticles`: initially empty; the UI appends user-entered articles here as **#4 onward**.
- `omittedGoogleArticleCount`: number of additional Google related entries intentionally not included in the automatic list.

The UI must not auto-fill positions #4 onward. It should provide manual input rows for article title and URL (with optional publisher/date metadata), plus an action to add another manual article. Manual entries are user-provided and must remain distinguishable from Google-extracted entries. Do not prepend a second duplicate lead outside the numbered list.

## Comparison and decision
The extracted cluster/article hierarchy corresponds to the rendered Google News Business page's card layout and preserves DOM order and membership. This is materially different from the current Apify Actor output, which is a flat list and cannot represent these cluster boundaries.

**QA status: structure extraction passed for three observed page loads. Production integration is not approved yet.**

## Remaining validation before database/UI integration
1. Test scrolling/lazy-loaded content and determine whether the extractor captures the full page or only initially loaded cards.
2. Implement and validate the manual article-entry UI in the application; this QA extractor only reserves the `manualArticles` data field.
3. Add resilient fallbacks and a selector-drift detector; Google CSS classes are undocumented and can change.
4. Confirm the exact required semantics: Google exposes story clusters (lead headline + related coverage), not an independently named topic taxonomy per cluster.
5. Review permitted access, rate limits, and operational/legal constraints before production automation.

No paid Apify Actor was run and no scraping credits were used for this browser prototype.


## QA card editor integration

The QA branch now includes a dedicated **Google News Cards** tab in `/digest-apify` and a reusable editor at `src/features/apify-digest/google-news-business-editor.tsx`.

- Imports the JSON array returned by `extractGoogleNewsBusinessCards(page)` into a new user-owned snapshot.
- Stores each native cluster as a card and only the first three Google entries as automatic articles.
- Allows editing title, URL, publisher, and publication time for positions 1–3.
- Keeps the original extracted values for restore.
- Adds/removes manual entries at position 4 and later.
- Saves card/article edits in the three dedicated Supabase tables and reloads from the database.
- Keeps this workspace separate from the Apify flat Article Store, Daily Digest, and SocioAPI.

### Additional SQL required for article images

The initial user-run SQL created the three tables without image URL columns. Before using the new editor, run this additive SQL in Supabase SQL Editor:

```sql
ALTER TABLE public.google_news_business_articles
  ADD COLUMN IF NOT EXISTS original_image_url TEXT,
  ADD COLUMN IF NOT EXISTS image_url TEXT;
```

### Remaining integration boundary

The browser extractor is still a QA Playwright script that accepts a Playwright Page. The Vercel application does not yet have a configured server-side browser runtime or browser provider. The editor therefore imports the extractor's JSON output; it does **not** claim that the one-click live fetch is connected. Do not replace this with the flat Apify dataset, because that would lose Google's native story-cluster membership.


## Live browser capture integration

The QA editor now includes **Ambil Berita Live**, backed by the Firecrawl Browser Scrape API.

- The authenticated TanStack server function is `fetchGoogleNewsBusinessSnapshot`.
- It requests a fresh browser-backed scrape (`maxAge: 0`) of the official Google News Indonesia Business topic page.
- The extraction prompt is constrained to native `.W8yrY` card boundaries and `.gPFEn` article links; positions 1–3 only are persisted automatically.
- The server validates Google News `/read/` article URLs, stores a new private snapshot, then inserts its cards and articles. Failed child inserts mark the snapshot `partial`.
- Firecrawl credentials remain server-only. Add `FIRECRAWL_API_KEY` to the Vercel **Preview** environment for this QA branch; do not expose it as a `VITE_*` variable and do not add it to Production.
- Each click can consume Firecrawl credits; the UI asks for confirmation before invoking the scrape.
- The live scraper does not call Apify and does not write to Daily Digest or SocioAPI.

### Database prerequisite

Run the additive SQL in Supabase SQL Editor before using live capture or saving images:

```sql
ALTER TABLE public.google_news_business_articles
  ADD COLUMN IF NOT EXISTS original_image_url TEXT,
  ADD COLUMN IF NOT EXISTS image_url TEXT;
```

### Validation status

The Firecrawl browser scrape was verified against the live Google News Business page and returned rendered HTML with the native Google News article/card selectors. The in-app JSON extraction and Supabase persistence still require a Vercel Preview deployment with `FIRECRAWL_API_KEY` configured, followed by an authenticated end-to-end click test.
