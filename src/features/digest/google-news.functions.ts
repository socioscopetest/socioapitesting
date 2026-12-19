import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

const FEEDS = {
  indonesia: 'https://news.google.com/home?hl=id&gl=ID&ceid=ID:id',
  dunia: 'https://news.google.com/world?hl=id&gl=ID&ceid=ID:id',
  bisnis: 'https://news.google.com/business?hl=id&gl=ID&ceid=ID:id',
} as const;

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

export const fetchDigestGoogleNewsSnapshot = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    editionId: z.string().uuid(),
    feed: z.enum(['indonesia','dunia','bisnis']),
    confirmCredits: z.literal(true),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const apiKey = process.env['FIRECRAWL_API_KEY']?.trim();
    if (!apiKey) throw new Error('FIRECRAWL_API_KEY belum dikonfigurasi di environment server.');
    const { data: edition, error: editionError } = await (context.supabase as any)
      .from('digest_editions').select('id').eq('id', data.editionId).eq('user_id', context.userId).maybeSingle();
    if (editionError || !edition) throw new Error('Edisi Digest tidak ditemukan atau bukan milik pengguna.');

    const sourceUrl = FEEDS[data.feed];
    const response = await fetch('https://api.firecrawl.dev/v2/scrape', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        url: sourceUrl,
        formats: [{
          type: 'json',
          prompt: [
            'Extract visible native Google News story cards from the rendered page.',
            'Use actual DOM card boundaries; do not invent, merge, rank, or AI-cluster topics.',
            'Preserve card order and all visible article anchors in each card in DOM order.',
            'The first article is the lead story; all following articles are related coverage.',
            'Do not truncate a card to four articles. Return up to 40 visible articles per card.',
            'Extract exact headline, absolute Google News article URL, publisher, publication datetime if visible, image URL if visible, and card more-coverage URL.',
            'Skip navigation, advertisements, and cards without an article.',
          ].join(' '),
          schema: {
            type: 'object',
            properties: {
              pageTitle: { type: 'string' },
              cards: { type: 'array', maxItems: 120, items: {
                type: 'object', properties: {
                  order: { type: 'integer' }, label: { type: ['string','null'] }, moreCoverageUrl: { type: ['string','null'] },
                  articles: { type: 'array', minItems: 1, maxItems: 40, items: {
                    type: 'object', properties: { title: { type: 'string' }, url: { type: 'string' }, publisher: { type: ['string','null'] }, publishedAt: { type: ['string','null'] }, imageUrl: { type: ['string','null'] } },
                    required: ['title','url'],
                  }},
                }, required: ['order','articles'],
              }},
            }, required: ['cards'],
          },
        }],
        onlyMainContent: false, maxAge: 0, waitFor: 2500, location: { country: 'ID', languages: ['id'] },
      }),
      signal: AbortSignal.timeout(90000), cache: 'no-store',
    });
    const payload = await response.json().catch(() => ({})) as Record<string, any>;
    if (!response.ok || payload.success === false) throw new Error(String(payload.error || payload.message || `Firecrawl HTTP ${response.status}`).slice(0,300));
    const dataPayload = payload.data && typeof payload.data === 'object' ? payload.data : payload;
    const parsed = pageSchema.safeParse(dataPayload.json ?? payload.json);
    if (!parsed.success) throw new Error('Struktur native card Google News tidak valid. Snapshot tidak disimpan.');

    const cards = parsed.data.cards.map((card, index) => ({
      ...card, order: index + 1,
      articles: card.articles.filter(article => {
        try { const url = new URL(article.url); return url.protocol === 'https:' && url.hostname === 'news.google.com' && url.pathname.startsWith('/read/'); }
        catch { return false; }
      }),
    })).filter(card => card.articles.length);
    if (!cards.length) throw new Error('Tidak ada kartu berita valid pada feed ini.');

    const db = context.supabase as any;
    const fetchedAt = new Date().toISOString();
    const { data: snapshot, error: snapshotError } = await db.from('digest_google_news_snapshots').insert({
      user_id: context.userId, edition_id: data.editionId, feed_key: data.feed, source_url: sourceUrl,
      fetched_at: fetchedAt, status: 'success', total_cards: cards.length,
      total_articles: cards.reduce((sum, card) => sum + card.articles.length, 0),
      extraction_metadata: { provider: 'firecrawl_browser', page_title: parsed.data.pageTitle ?? null,
        credits_used: payload.creditsUsed ?? dataPayload.metadata?.creditsUsed ?? null,
        article_limit_per_card: 40, extraction_limit_note: 'Up to 40 visible anchors per native card; no four-source cap.' },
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
    return { snapshotId: snapshot.id, feed: data.feed, cardCount: cards.length, articleCount: cards.reduce((sum, card) => sum + card.articles.length, 0), fetchedAt, creditsUsed: payload.creditsUsed ?? dataPayload.metadata?.creditsUsed ?? null };
  });
