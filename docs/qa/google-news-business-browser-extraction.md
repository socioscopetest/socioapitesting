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
Observed in one browser session:
- Page title and heading matched the Business tab.
- 64 native story clusters extracted in DOM order.
- 255 article entries extracted across those clusters.
- 0 article URLs failed the expected `https://news.google.com/read/` host/path check after using the browser-resolved `anchor.href`.
- The first cluster contained one lead story and three related articles; its "more coverage" link resolved to a Google News `/stories/` page.
- The second cluster also contained one lead story and three related articles.

Example first cluster:
- Lead: "Bitcoin anjlok 16% ke level terendah sejak Januari 2024 akibat kekhawatiran kuantum" — Investing.com Indonesia
- Related: Kompas.com, KONTAN, Bareksa.com
- Google News "more coverage" link preserved separately.

## Comparison and decision
The extracted cluster/article hierarchy corresponds to the rendered Google News Business page's card layout and preserves DOM order and membership. This is materially different from the current Apify Actor output, which is a flat list and cannot represent these cluster boundaries.

**QA status: structure extraction passed for this observed page load. Production integration is not approved yet.**

## Remaining validation before database/UI integration
1. Repeat the browser extraction in at least two additional live page loads and compare cluster order/count and article membership to each rendered page.
2. Test scrolling/lazy-loaded content and determine whether the extractor captures the full page or only initially loaded cards.
3. Add resilient fallbacks and a selector-drift detector; Google CSS classes are undocumented and can change.
4. Confirm the exact required semantics: Google exposes story clusters (lead headline + related coverage), not an independently named topic taxonomy per cluster.
5. Review permitted access, rate limits, and operational/legal constraints before production automation.

No paid Apify Actor was run and no scraping credits were used for this browser prototype.
