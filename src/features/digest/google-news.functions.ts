import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

// Start with the exact Indonesia topic URL supplied for the first live validation.
// World and Business are intentionally not enabled until Indonesia is verified.
const INDONESIA_FEED_URL = 'https://news.google.com/topics/CAAqIQgKIhtDQkFTRGdvSUwyMHZNRE55ZVc0U0FtbGtLQUFQAQ?hl=id&gl=ID&ceid=ID%3Aid';

const articleSchema = z.object({
  title: z.string().trim().min(1).max(1200),
  url: z.string().url().max(4000),
  publisher: z.string().max(300).nullable().optional(),
  publishedAt: z.string().nullable().optional(),
  imageUrl: z.string().url().nullable().optional(),
});
const cardSchema = z.object({
  order: z.number().int().positive(),
  label: z.string().max(500).nullable().optional(),
  moreCoverageUrl: z.string().url().nullable().optional(),
  articles: z.array(articleSchema).min(1).max(40),
});
const pageSchema = z.object({ pageTitle: z.string().optional(), cards: z.array(cardSchema).min(1).max(120) });

type HtmlNode = { tag: string; attrs: Record<string, string>; parent: HtmlNode | null; children: HtmlNode[]; text: string };
const voidTags = new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);

function decodeHtml(value: string): string {
  return value.replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)));
}

function parseHtmlTree(html: string): HtmlNode {
  const root: HtmlNode = { tag: '#root', attrs: {}, parent: null, children: [], text: '' };
  const stack: HtmlNode[] = [root];
  const tokens = html.match(/<!--[\s\S]*?-->|<![^>]*>|<[^>]+>|[^<]+/g) ?? [];
  for (const token of tokens) {
    if (token.startsWith('<!--') || token.startsWith('<!')) continue;
    if (token.startsWith('</')) {
      const tag = token.slice(2, -1).trim().toLowerCase();
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tag === tag) { stack.length = i; break; }
      }
      continue;
    }
    if (token.startsWith('<')) {
      const match = token.match(/^<\s*([\w:-]+)([\s\S]*?)\/?\s*>$/);
      if (!match) continue;
      const tag = match[1].toLowerCase();
      const attrs: Record<string, string> = {};
      const attrText = match[2];
      const attrPattern = /([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>\x60]+)))?/g;
      let attr: RegExpExecArray | null;
      while ((attr = attrPattern.exec(attrText))) attrs[attr[1].toLowerCase()] = decodeHtml(attr[2] ?? attr[3] ?? attr[4] ?? '');
      const parent = stack[stack.length - 1];
      const node: HtmlNode = { tag, attrs, parent, children: [], text: '' };
      parent.children.push(node);
      if (!voidTags.has(tag) && !token.endsWith('/>')) stack.push(node);
      continue;
    }
    stack[stack.length - 1].text += decodeHtml(token);
  }
  return root;
}

function descendants(node: HtmlNode, predicate: (item: HtmlNode) => boolean): HtmlNode[] {
  const found: HtmlNode[] = [];
  const visit = (current: HtmlNode) => {
    if (predicate(current)) found.push(current);
    current.children.forEach(visit);
  };
  visit(node);
  return found;
}
function nodeText(node: HtmlNode): string {
  return [node.text, ...node.children.map(nodeText)].join(' ').replace(/\s+/g, ' ').trim();
}
function absoluteUrl(href: string, base: string): string | null {
  try { const url = new URL(href, base); return url.protocol === 'https:' ? url.toString() : null; } catch { return null; }
}
function isNewsUrl(value: string): boolean {
  try { const url = new URL(value); return url.hostname === 'news.google.com' && (/^\/read\//.test(url.pathname) || /^\/rss\/articles\//.test(url.pathname) || /^\/articles\//.test(url.pathname)); }
  catch { return false; }
}

// Parse the rendered page without AI clustering. Google News' story-card containers
// are identified from the rendered DOM and their child story links stay in DOM order.
// If the page markup no longer exposes a defensible card boundary, fail closed.
function extractNativeCards(html: string, sourceUrl: string) {
  const root = parseHtmlTree(html);
  const pageTitle = descendants(root, node => node.tag === 'title')[0];
  const storyAnchors = descendants(root, node => node.tag === 'a' && !!node.attrs.href)
    .map(node => ({ node, url: absoluteUrl(node.attrs.href, sourceUrl), title: nodeText(node) }))
    .filter(item => item.url && isNewsUrl(item.url) && item.title.length > 0);

  if (!storyAnchors.length) throw new Error('Decodo berhasil mengambil HTML, tetapi tautan berita Google News tidak ditemukan.');

  const assigned = new Set<HtmlNode>();
  const cards: Array<{ order:number; label:string|null; moreCoverageUrl:string|null; articles:Array<z.infer<typeof articleSchema>> }> = [];

  for (const item of storyAnchors) {
    if (assigned.has(item.node)) continue;
    let container: HtmlNode | null = item.node.parent;
    let selectedContainer: HtmlNode | null = null;
    let depth = 0;
    while (container && container !== root && depth < 9) {
      const links = descendants(container, node => node.tag === 'a' && !!node.attrs.href)
        .map(node => ({ node, url: absoluteUrl(node.attrs.href, sourceUrl), title: nodeText(node) }))
        .filter(link => link.url && isNewsUrl(link.url) && link.title.length > 0);
      const moreLink = descendants(container, node => node.tag === 'a' && !!node.attrs.href)
        .map(node => ({ url: absoluteUrl(node.attrs.href, sourceUrl), text: nodeText(node) }))
        .find(link => link.url && /more coverage|full coverage|liputan lainnya|lihat .*lainnya|judul & perspektif/i.test(link.text));
      if (links.length >= 2 && links.length <= 40 && (moreLink || container.tag === 'article' || /story|cluster|card/i.test(container.attrs.class ?? ''))) {
        selectedContainer = container;
        break;
      }
      container = container.parent;
      depth++;
    }

    // A lone story can be a native card only when it is inside an article element.
    if (!selectedContainer) {
      container = item.node.parent;
      depth = 0;
      while (container && container !== root && depth < 7 && container.tag !== 'article') { container = container.parent; depth++; }
      if (container?.tag === 'article') selectedContainer = container;
    }
    if (!selectedContainer) continue;

    const links = descendants(selectedContainer, node => node.tag === 'a' && !!node.attrs.href)
      .map(node => ({ node, url: absoluteUrl(node.attrs.href, sourceUrl), title: nodeText(node) }))
      .filter(link => link.url && isNewsUrl(link.url) && link.title.length > 0);
    if (!links.length) continue;
    const unique = links.filter((link, index) => links.findIndex(other => other.url === link.url) === index);
    unique.forEach(link => assigned.add(link.node));
    const more = descendants(selectedContainer, node => node.tag === 'a' && !!node.attrs.href)
      .map(node => ({ url: absoluteUrl(node.attrs.href, sourceUrl), text: nodeText(node) }))
      .find(link => link.url && /more coverage|full coverage|liputan lainnya|lihat .*lainnya|judul & perspektif/i.test(link.text));
    const label = selectedContainer.attrs['aria-label'] ?? selectedContainer.attrs['data-title'] ?? null;
    const articles = unique.slice(0, 40).map(link => {
      const image = descendants(link.node, node => node.tag === 'img')[0];
      const time = descendants(link.node, node => node.tag === 'time')[0];
      const publisher = descendants(link.node, node => node.tag === 'div' || node.tag === 'span')
        .map(nodeText).find(text => text.length > 1 && text.length < 100 && !text.includes(link.title)) ?? null;
      return { title: link.title, url: link.url!, publisher, publishedAt: time?.attrs.datetime ?? null,
        imageUrl: image ? absoluteUrl(image.attrs.src ?? image.attrs['data-src'] ?? '', sourceUrl) : null };
    });
    cards.push({ order: cards.length + 1, label, moreCoverageUrl: more?.url ?? null, articles });
  }

  if (!cards.length) throw new Error('HTML berhasil diambil, tetapi batas kartu asli Google News tidak dapat dikenali dengan aman. Tidak ada snapshot yang disimpan.');
  return pageSchema.parse({ pageTitle: pageTitle ? nodeText(pageTitle) : undefined, cards });
}

export const fetchDigestGoogleNewsSnapshot = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    editionId: z.string().uuid(),
    feed: z.literal('indonesia'),
    confirmCredits: z.literal(true),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const apiKey = process.env['DECODO_API_KEY']?.trim();
    if (!apiKey) throw new Error('DECODO_API_KEY belum dikonfigurasi di environment Preview.');
    const { data: edition, error: editionError } = await (context.supabase as any)
      .from('digest_editions').select('id').eq('id', data.editionId).eq('user_id', context.userId).maybeSingle();
    if (editionError || !edition) throw new Error('Edisi Digest tidak ditemukan atau bukan milik pengguna.');

    const sourceUrl = INDONESIA_FEED_URL;
    // Decodo returns the target page inside results[0].content. A top-level
    // status=failed with 612/613 can have no results at all; retry once with
    // the opposite rendering mode before reporting a useful diagnostic.
    // Match the verified Decodo Playground request: premium proxy pool
    // plus rendered HTML. Keep the fallback on the same proxy pool.
    const attempts: Array<Record<string, string>> = [
      { url: sourceUrl, proxy_pool: 'premium', headless: 'html' },
      { url: sourceUrl, proxy_pool: 'premium' },
    ];
    let result: Record<string, any> | null = null;
    let payload: Record<string, any> = {};
    let responseStatus = 0;
    for (const requestBody of attempts) {
      const response = await fetch('https://data.decodo.com/v1/scrape', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(90000),
        cache: 'no-store',
      });
      responseStatus = response.status;
      const responseText = await response.text();
      try { payload = JSON.parse(responseText) as Record<string, any>; }
      catch { payload = { message: responseText.slice(0, 240) }; }
      if (!response.ok) {
        throw new Error(String(payload.message || payload.error || `Decodo HTTP ${response.status}`).slice(0, 300));
      }
      result = Array.isArray(payload.results) ? (payload.results[0] ?? null) : null;
      const content = typeof result?.content === 'string' ? result.content : typeof result?.html === 'string' ? result.html : '';
      const targetStatus = Number(result?.status_code ?? 0);
      if (content && (!targetStatus || targetStatus < 400)) break;
      const apiStatus = Number(payload.status_code ?? 0);
      if (apiStatus !== 612 && apiStatus !== 613 && targetStatus < 400) break;
      result = null;
    }
    const html = typeof result?.content === 'string' ? result.content : typeof result?.html === 'string' ? result.html : '';
    if (!html || Number(result?.status_code ?? 0) >= 400) {
      const code = payload.status_code ?? result?.status_code ?? responseStatus;
      const message = String(payload.message ?? payload.error ?? '');
      const taskId = String(payload.task_id ?? result?.task_id ?? '');
      const responseType = String(result?.type ?? 'unavailable');
      throw new Error(
        `Decodo gagal mengambil konten Google News (code ${code || 'unknown'}, type ${responseType}). ${message.slice(0, 180)} ${taskId ? `Task: ${taskId}.` : ''} Periksa status task di Decodo; API HTTP ${responseStatus} tidak selalu berarti halaman target berhasil.`.trim(),
      );
    }

    const parsed = extractNativeCards(html, sourceUrl);
    const cards = parsed.cards.map((card, index) => ({
      ...card, order: index + 1,
      articles: card.articles.filter(article => isNewsUrl(article.url)),
    })).filter(card => card.articles.length);
    if (!cards.length) throw new Error('Tidak ada kartu berita Google News yang valid. Snapshot tidak disimpan.');

    const db = context.supabase as any;
    const fetchedAt = new Date().toISOString();
    const { data: snapshot, error: snapshotError } = await db.from('digest_google_news_snapshots').insert({
      user_id: context.userId, edition_id: data.editionId, feed_key: data.feed, source_url: sourceUrl,
      fetched_at: fetchedAt, status: 'success', total_cards: cards.length,
      total_articles: cards.reduce((sum, card) => sum + card.articles.length, 0),
      extraction_metadata: { provider: 'decodo_web_data_api', page_title: parsed.pageTitle ?? null,
        status_code: result?.status_code ?? null, article_limit_per_card: 40,
        extraction_limit_note: 'DOM-derived native-card extraction; no AI clustering and no four-source cap.' },
    }).select('id').single();
    if (snapshotError || !snapshot) throw new Error('Gagal menyimpan snapshot Google News: ' + (snapshotError?.message ?? 'unknown'));
    for (const card of cards) {
      const { data: savedCard, error: cardError } = await db.from('digest_google_news_cards').insert({
        snapshot_id: snapshot.id, user_id: context.userId, edition_id: data.editionId, card_order: card.order,
        native_label: card.label ?? null, more_coverage_url: card.moreCoverageUrl ?? null, lead_original_title: card.articles[0]?.title ?? null,
      }).select('id').single();
      if (cardError || !savedCard) throw new Error('Gagal menyimpan kartu Google News: ' + (cardError?.message ?? 'unknown'));
      const rows = card.articles.map((article, index) => ({
        snapshot_id: snapshot.id, card_id: savedCard.id, user_id: context.userId, edition_id: data.editionId,
        position: index + 1, article_role: index === 0 ? 'lead' : 'related', title: article.title,
        google_news_url: article.url, publisher: article.publisher ?? null,
        published_at: article.publishedAt && !Number.isNaN(Date.parse(article.publishedAt)) ? new Date(article.publishedAt).toISOString() : null,
        image_url: article.imageUrl ?? null,
      }));
      const { error: articleError } = await db.from('digest_google_news_articles').insert(rows);
      if (articleError) throw new Error('Gagal menyimpan sumber kartu: ' + articleError.message);
    }
    return { snapshotId: snapshot.id, feed: data.feed, cardCount: cards.length,
      articleCount: cards.reduce((sum, card) => sum + card.articles.length, 0), fetchedAt,
      provider: 'decodo_web_data_api', statusCode: result?.status_code ?? null };
  });
