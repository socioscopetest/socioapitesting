/**
 * QA-only Google News Business browser extractor.
 *
 * The caller supplies a Playwright Page. This module deliberately does not
 * persist data, call Apify, or touch the application database.
 *
 * Google News renders a native story cluster as .W8yrY. Within it:
 * - .IBr9hb is the lead story
 * - .UwIKyb entries are related perspectives in the same cluster
 * - a.jKHa4e links to Google's "more coverage" page for that cluster
 *
 * The automatic `articles` list is capped at three entries: lead first,
 * then the first two related stories. Additional entries are manual-only.
 *
 * These selectors are implementation details of Google News and must be
 * revalidated before production use.
 */

export const GOOGLE_NEWS_BUSINESS_URL =
  "https://news.google.com/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNRGx6TVdZU0FtbGtHZ0pKUkNnQVAB?hl=id&gl=ID&ceid=ID%3Aid";

export async function extractGoogleNewsBusinessCards(page) {
  await page.goto(GOOGLE_NEWS_BUSINESS_URL, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  await page.locator("main .W8yrY").first().waitFor({ timeout: 20000 });

  return page.locator("main .W8yrY").evaluateAll((cards) => {
    const extractArticle = (anchor) => {
      const item = anchor.closest(".IBr9hb, .UwIKyb") || anchor.parentElement;
      const image = item.querySelector("figure img") || item.querySelector("img");

      return {
        title: anchor.innerText.trim(),
        url: anchor.href,
        publisher: item.querySelector(".vr1PYe")?.innerText.trim() || null,
        publishedAt: item.querySelector("time")?.getAttribute("datetime") || null,
        imageUrl: image?.src || null,
      };
    };

    return cards
      .map((card, order) => {
        const extractedArticles = [...card.querySelectorAll("a.gPFEn")]
          .map(extractArticle)
          .filter((article) => article.title && article.url);
        const articles = extractedArticles.slice(0, 3);

        const moreCoverage = card.querySelector("a.jKHa4e");

        return {
          order,
          lead: articles[0] || null,
          // Automatic list: #1 lead + #2 and #3 related articles.
          articles,
          articleCount: articles.length,
          // The UI adds user-entered items here; never auto-fill #4 onward.
          manualArticles: [],
          omittedGoogleArticleCount: Math.max(0, extractedArticles.length - 3),
          moreCoverageUrl: moreCoverage?.href || null,
        };
      })
      .filter((card) => card.lead);
  });
}

/**
 * QA usage:
 *   const cards = await extractGoogleNewsBusinessCards(page);
 *   const snapshot = {
 *     source: "google-news-business",
 *     fetchedAt: new Date().toISOString(),
 *     pageUrl: page.url(),
 *     pageTitle: await page.title(),
 *     heading: await page.locator("main h1").first().innerText(),
 *     cardCount: cards.length,
 *     articleCount: cards.reduce((sum, card) => sum + card.articleCount, 0),
 *     cards,
 *   };
 *
 * Do not import this module from production routes until selector stability,
 * Google page comparison, and legal/operational review are complete.
 */
