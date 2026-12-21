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
        if (stack[i]?.tag === tag) { stack.length = i; break; }
      }
      continue;
    }
    if (token.startsWith('<')) {
      const match = token.match(/^<\s*([\w:-]+)([\s\S]*?)\/?\s*>$/);
      if (!match) continue;
      const tag = (match[1] ?? '').toLowerCase();
      const attrs: Record<string, string> = {};
      const attrText = match[2] ?? '';
      const attrPattern = /([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>\x60]+)))?/g;
      let attr: RegExpExecArray | null;
      while ((attr = attrPattern.exec(attrText))) attrs[(attr[1] ?? '').toLowerCase()] = decodeHtml(attr[2] ?? attr[3] ?? attr[4] ?? '');
      const parent = stack[stack.length - 1] ?? root;
      const node: HtmlNode = { tag, attrs, parent, children: [], text: '' };
      parent.children.push(node);
      if (!voidTags.has(tag) && !token.endsWith('/>')) stack.push(node);
      continue;
    }
    (stack[stack.length - 1] ?? root).text += decodeHtml(token);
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
  const storyAnchors = descendants(root, node => node.tag === 'a' && !!node.attrs['href'])
    .map(node => ({ node, url: absoluteUrl(node.attrs['href'] ?? '', sourceUrl), title: nodeText(node) }))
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
      const links = descendants(container, node => node.tag === 'a' && !!node.attrs['href'])
        .map(node => ({ node, url: absoluteUrl(node.attrs['href'] ?? '', sourceUrl), title: nodeText(node) }))
        .filter(link => link.url && isNewsUrl(link.url) && link.title.length > 0);
      const moreLink = descendants(container, node => node.tag === 'a' && !!node.attrs['href'])
        .map(node => ({ url: absoluteUrl(node.attrs['href'] ?? '', sourceUrl), text: nodeText(node) }))
        .find(link => link.url && /more coverage|full coverage|liputan lainnya|lihat .*lainnya|judul & perspektif/i.test(link.text));
      if (links.length >= 2 && links.length <= 40 && (moreLink || container.tag === 'article' || /story|cluster|card/i.test(container.attrs['class'] ?? ''))) {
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

    const links = descendants(selectedContainer, node => node.tag === 'a' && !!node.attrs['href'])
      .map(node => ({ node, url: absoluteUrl(node.attrs['href'] ?? '', sourceUrl), title: nodeText(node) }))
      .filter(link => link.url && isNewsUrl(link.url) && link.title.length > 0);
    if (!links.length) continue;
    const unique = links.filter((link, index) => links.findIndex(other => other.url === link.url) === index);
    unique.forEach(link => assigned.add(link.node));
    const more = descendants(selectedContainer, node => node.tag === 'a' && !!node.attrs['href'])
      .map(node => ({ url: absoluteUrl(node.attrs['href'] ?? '', sourceUrl), text: nodeText(node) }))
      .find(link => link.url && /more coverage|full coverage|liputan lainnya|lihat .*lainnya|judul & perspektif/i.test(link.text));
    const label = selectedContainer.attrs['aria-label'] ?? selectedContainer.attrs['data-title'] ?? null;
    const articles = unique.slice(0, 40).map(link => {
      const image = descendants(link.node, node => node.tag === 'img')[0];
      const time = descendants(link.node, node => node.tag === 'time')[0];
      const publisher = descendants(link.node, node => node.tag === 'div' || node.tag === 'span')
        .map(nodeText).find(text => text.length > 1 && text.length < 100 && !text.includes(link.title)) ?? null;
      return { title: link.title, url: link.url!, publisher, publishedAt: time?.attrs['datetime'] ?? null,
        imageUrl: image ? absoluteUrl(image.attrs['src'] ?? image.attrs['data-src'] ?? '', sourceUrl) : null };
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
    // Two controlled attempts against the Indonesian geo: rendered HTML first,
    // then the non-rendered response. Never repeat an identical billable request.
    // A result is accepted only after the native Google News card parser validates it.
    const attempts: Array<{ body: Record<string, string>; renderingMode: 'html' | 'default' }> = [
      { body: { url: sourceUrl, proxy_pool: 'premium', headless: 'html', geo: 'id' }, renderingMode: 'html' },
      { body: { url: sourceUrl, proxy_pool: 'premium', geo: 'id' }, renderingMode: 'default' },
    ];
    const db = context.supabase as any;
    const { assertIntegrationEnabled, startRequestActivity, finishRequestActivity } = await import('@/features/monitoring/integration-registry.server');
    await assertIntegrationEnabled(db, context.userId, 'decodo', 'google_news_indonesia_snapshot');
    const requestActivity = await startRequestActivity(db, context.userId, 'decodo', 'google_news_indonesia_snapshot', { editionId: data.editionId, feed: data.feed });
    const attemptHistory: Array<{ attemptNo:number; taskId:string|null; httpStatus:number|null; apiStatusCode:number|null; targetStatusCode:number|null; responseType:string|null; outcome:string; renderingMode:string; geo:string }> = [];
    let result: Record<string, any> | null = null;
    let parsed: z.infer<typeof pageSchema> | null = null;
    let lastError = '';
    let lastTaskId = '';

    for (let index = 0; index < attempts.length; index++) {
      const attempt = attempts[index];
      if (!attempt) continue;
      let httpStatus: number | null = null;
      let payload: Record<string, any> = {};
      let target: Record<string, any> | null = null;
      let outcome: 'success' | 'failed' | 'invalid_content' = 'failed';
      let errorMessage = '';
      try {
        const response = await fetch('https://data.decodo.com/v1/scrape', {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(attempt.body),
          signal: AbortSignal.timeout(90000),
          cache: 'no-store',
        });
        httpStatus = response.status;
        const responseText = await response.text();
        try { payload = JSON.parse(responseText) as Record<string, any>; }
        catch { payload = { message: responseText.slice(0, 240) }; }
        target = Array.isArray(payload['results']) ? (payload['results'][0] ?? null) : null;
        const taskId = String(payload['task_id'] ?? target?.['task_id'] ?? '') || null;
        if (taskId) lastTaskId = taskId;
        const apiStatusCode = Number(payload['status_code'] ?? 0) || null;
        const targetStatusCode = Number(target?.['status_code'] ?? 0) || null;
        const responseType = String(target?.['type'] ?? payload['type'] ?? '') || null;
        const html = typeof target?.['content'] === 'string' ? target['content'] : typeof target?.['html'] === 'string' ? target['html'] : '';

        if (!response.ok) {
          errorMessage = String(payload['message'] || payload['error'] || `Decodo HTTP ${response.status}`).slice(0, 300);
        } else if (!html || (targetStatusCode !== null && targetStatusCode >= 400) || (apiStatusCode !== null && [612, 613].includes(apiStatusCode))) {
          errorMessage = String(payload['message'] ?? target?.['message'] ?? 'Decodo tidak mengembalikan konten halaman yang dapat digunakan.').slice(0, 300);
        } else {
          try {
            parsed = extractNativeCards(html, sourceUrl);
            outcome = 'success';
            result = target;
          } catch (parseError) {
            outcome = 'invalid_content';
            errorMessage = (parseError instanceof Error ? parseError.message : 'Struktur Google News tidak valid.').slice(0, 300);
          }
        }

        const logRow = {
          user_id: context.userId, edition_id: data.editionId, feed_key: data.feed,
          attempt_no: index + 1, rendering_mode: attempt.renderingMode, geo: 'id',
          task_id: taskId, http_status: httpStatus, api_status: String(payload['status'] ?? '') || null,
          api_status_code: apiStatusCode, target_status_code: targetStatusCode,
          response_type: responseType, outcome, error_message: errorMessage || null,
        };
        const { error: logError } = await db.from('digest_google_news_fetch_attempts').insert(logRow);
        if (logError) throw new Error('Gagal mencatat audit percobaan Decodo: ' + logError.message);

        attemptHistory.push({
          attemptNo: index + 1, taskId, httpStatus, apiStatusCode, targetStatusCode,
          responseType, outcome, renderingMode: attempt.renderingMode, geo: 'id',
        });
        if (outcome === 'success' && parsed) break;
        lastError = errorMessage || `Percobaan ${index + 1} gagal.`;
      } catch (attemptError) {
        // An audit-write failure is fatal: never continue to a paid retry or snapshot
        // when the attempt cannot be reliably recorded.
        if (attemptError instanceof Error && attemptError.message.startsWith('Gagal mencatat audit percobaan Decodo:')) {
          throw attemptError;
        }
        // Preserve the audit trail even for network/timeout errors.
        errorMessage = (attemptError instanceof Error ? attemptError.message : 'Kesalahan request Decodo.').slice(0, 300);
        const { error: logError } = await db.from('digest_google_news_fetch_attempts').insert({
          user_id: context.userId, edition_id: data.editionId, feed_key: data.feed,
          attempt_no: index + 1, rendering_mode: attempt.renderingMode, geo: 'id',
          task_id: String(payload['task_id'] ?? target?.['task_id'] ?? '') || null,
          http_status: httpStatus, api_status: String(payload['status'] ?? '') || null,
          api_status_code: Number(payload['status_code'] ?? 0) || null,
          target_status_code: Number(target?.['status_code'] ?? 0) || null,
          response_type: String(target?.['type'] ?? payload['type'] ?? '') || null,
          outcome: 'failed', error_message: errorMessage,
        });
        if (logError) throw new Error('Gagal mencatat audit percobaan Decodo: ' + logError.message);
        attemptHistory.push({
          attemptNo: index + 1, taskId: String(payload['task_id'] ?? target?.['task_id'] ?? '') || null,
          httpStatus, apiStatusCode: Number(payload['status_code'] ?? 0) || null,
          targetStatusCode: Number(target?.['status_code'] ?? 0) || null,
          responseType: String(target?.['type'] ?? payload['type'] ?? '') || null,
          outcome: 'failed', renderingMode: attempt.renderingMode, geo: 'id',
        });
        lastError = errorMessage;
      }
    }

    if (!parsed || !result) {
      const taskIds = attemptHistory.map(item => item.taskId).filter(Boolean).join(', ') || lastTaskId || 'tidak tersedia';
      await finishRequestActivity(db, context.userId, requestActivity, { status: 'failed', httpStatus: attemptHistory.at(-1)?.httpStatus ?? null, errorCode: 'DECODO_FETCH_FAILED', errorMessage: lastError || 'Konten Google News tidak valid.' });
      throw new Error(
        `Google News Indonesia belum berhasil diambil setelah ${attemptHistory.length} percobaan terkontrol. Task ID: ${taskIds}. Detail terakhir: ${lastError || 'konten tidak valid'}. Tidak ada snapshot yang disimpan.`,
      );
    }

    const cards = parsed.cards.map((card, index) => ({
      ...card, order: index + 1,
      articles: card.articles.filter(article => isNewsUrl(article.url)),
    })).filter(card => card.articles.length);
    if (!cards.length) throw new Error('Tidak ada kartu berita Google News yang valid. Snapshot tidak disimpan.');

    const fetchedAt = new Date().toISOString();
    const { data: snapshot, error: snapshotError } = await db.from('digest_google_news_snapshots').insert({
      user_id: context.userId, edition_id: data.editionId, feed_key: data.feed, source_url: sourceUrl,
      fetched_at: fetchedAt, status: 'success', total_cards: cards.length,
      total_articles: cards.reduce((sum, card) => sum + card.articles.length, 0),
      extraction_metadata: { provider: 'decodo_web_data_api', page_title: parsed.pageTitle ?? null,
        status_code: result?.['status_code'] ?? null, attempt_history: attemptHistory, article_limit_per_card: 40,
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
    await finishRequestActivity(db, context.userId, requestActivity, {
      status: 'completed', httpStatus: attemptHistory.at(-1)?.httpStatus ?? null,
      resultCount: cards.reduce((sum, card) => sum + card.articles.length, 0),
      metadata: { cardCount: cards.length, attempts: attemptHistory.length },
    });
    return { snapshotId: snapshot.id, feed: data.feed, cardCount: cards.length,
      articleCount: cards.reduce((sum, card) => sum + card.articles.length, 0), fetchedAt,
      provider: 'decodo_web_data_api', statusCode: result?.['status_code'] ?? null, attempts: attemptHistory };
  });
