import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

const SOURCE_URL = 'https://news.google.com/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNRGx6TVdZU0FtbGtHZ0pKUkNnQVAB?hl=id&gl=ID&ceid=ID%3Aid';

const articleSchema = z.object({
  title: z.string().trim().min(1).max(1000),
  url: z.string().url().max(4000),
  publisher: z.string().max(300).nullable().optional(),
  publishedAt: z.string().nullable().optional(),
  imageUrl: z.string().nullable().optional(),
});

const extractedCardSchema = z.object({
  order: z.number().int().nonnegative(),
  articles: z.array(articleSchema).min(1).max(3),
  moreCoverageUrl: z.string().url().nullable().optional(),
});

const extractedPageSchema = z.object({
  pageTitle: z.string().optional(),
  heading: z.string().optional(),
  cards: z.array(extractedCardSchema).min(1).max(100),
});


function normalizePublishedAt(value: string | null | undefined, referenceTime: Date): string | null {
  if (!value?.trim()) return null;
  const raw = value.trim();
  const absolute = new Date(raw);
  if (!Number.isNaN(absolute.getTime())) return absolute.toISOString();

  const normalized = raw.toLowerCase().replace(/\s+/g, ' ').trim();
  if (/^(kemarin|yesterday)$/.test(normalized)) {
    const date = new Date(referenceTime);
    date.setDate(date.getDate() - 1);
    return date.toISOString();
  }
  if (/^(baru saja|baru-baru ini|just now|moments ago)$/.test(normalized)) return referenceTime.toISOString();

  const match = normalized.match(/(\d+)\s*(detik|second|seconds|sec|menit|minute|minutes|min|jam|hour|hours|hr|hari|day|days|minggu|week|weeks|bulan|month|months|tahun|year|years)\s*(yang\s*)?(lalu|ago)?/);
  if (!match) return null;
  const amount = Number(match[1]);
  const unit = match[2];
  const multipliers: Record<string, number> = {
    detik: 1_000, second: 1_000, seconds: 1_000, sec: 1_000,
    menit: 60_000, minute: 60_000, minutes: 60_000, min: 60_000,
    jam: 3_600_000, hour: 3_600_000, hours: 3_600_000, hr: 3_600_000,
    hari: 86_400_000, day: 86_400_000, days: 86_400_000,
    minggu: 604_800_000, week: 604_800_000, weeks: 604_800_000,
    bulan: 2_592_000_000, month: 2_592_000_000, months: 2_592_000_000,
    tahun: 31_536_000_000, year: 31_536_000_000, years: 31_536_000_000,
  };
  const multiplier = unit ? multipliers[unit] : undefined;
  return Number.isFinite(amount) && multiplier ? new Date(referenceTime.getTime() - amount * multiplier).toISOString() : null;
}

function record(value: unknown): Record<string, any> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, any> : {};
}

/**
 * Fetches Google News' rendered Business page through Firecrawl's browser-backed
 * scraper, extracts native story clusters, and persists a private snapshot.
 * FIRECRAWL_API_KEY must be configured server-side in the target Vercel environment.
 */
export const fetchGoogleNewsBusinessSnapshot = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ confirmCredits: z.literal(true) }).parse(input))
  .handler(async ({ context }) => {
    const apiKey = process.env['FIRECRAWL_API_KEY']?.trim();
    if (!apiKey) throw new Error('FIRECRAWL_API_KEY belum dikonfigurasi pada environment Vercel ini. Tambahkan secret sebelum mengambil berita live.');

    let response: Response;
    try {
      response = await fetch('https://api.firecrawl.dev/v2/scrape', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          url: SOURCE_URL,
          formats: [{
            type: 'json',
            prompt: [
              'Extract the visible native Google News story clusters from the Indonesian Google News page whose topic heading is Bisnis.',
              'Use the actual rendered DOM card boundaries (.W8yrY). Do not create or infer topic categories.',
              'Within each card, preserve DOM order of article anchors (.gPFEn): position 1 is the lead article, positions 2 and 3 are the first two related articles.',
              'Return no more than three articles per card. Do not include fourth or later articles; those will be entered manually by the user.',
              'For each article extract exact title, absolute Google News article URL, publisher, ISO publication datetime when available, and image URL when available.',
              'Return the card more-coverage URL from a.jKHa4e when present. Do not merge different DOM cards.',
              'Skip navigation, advertisements, and cards without a lead article.',
            ].join(' '),
            schema: {
              type: 'object',
              properties: {
                pageTitle: { type: 'string' },
                heading: { type: 'string' },
                cards: {
                  type: 'array',
                  maxItems: 100,
                  items: {
                    type: 'object',
                    properties: {
                      order: { type: 'integer' },
                      articles: {
                        type: 'array',
                        minItems: 1,
                        maxItems: 3,
                        items: {
                          type: 'object',
                          properties: {
                            title: { type: 'string' },
                            url: { type: 'string' },
                            publisher: { type: ['string', 'null'] },
                            publishedAt: { type: ['string', 'null'] },
                            imageUrl: { type: ['string', 'null'] },
                          },
                          required: ['title', 'url'],
                        },
                      },
                      moreCoverageUrl: { type: ['string', 'null'] },
                    },
                    required: ['order', 'articles'],
                  },
                },
              },
              required: ['cards'],
            },
          }],
          onlyMainContent: false,
          maxAge: 0,
          waitFor: 2500,
          location: { country: 'ID', languages: ['id'] },
        }),
        signal: AbortSignal.timeout(60000),
        cache: 'no-store',
        redirect: 'manual',
      });
    } catch (cause) {
      const timeout = cause instanceof Error && (cause.name === 'TimeoutError' || cause.name === 'AbortError');
      throw new Error(timeout ? 'Pengambilan Google News timeout setelah 90 detik.' : 'Server tidak dapat menghubungi layanan browser Firecrawl.');
    }

    const payload = record(await response.json().catch(() => null));
    if (!response.ok || payload['success'] === false) {
      const message = typeof payload['error'] === 'string'
        ? payload['error']
        : typeof payload['message'] === 'string' ? payload['message'] : `HTTP ${response.status}`;
      console.error('Google News Firecrawl scrape failed:', response.status, message.slice(0, 300));
      throw new Error(`Pengambilan Google News gagal (HTTP ${response.status}): ${message.slice(0, 240)}`);
    }

    const data = record(payload['data']);
    const extractedValue = data['json'] ?? payload['json'];
    const parsed = extractedPageSchema.safeParse(extractedValue);
    if (!parsed.success) {
      console.error('Google News extraction schema mismatch:', parsed.error.issues.slice(0, 5));
      throw new Error('Google News berhasil dibuka, tetapi struktur card tidak cocok dengan format yang diharapkan. Snapshot tidak dibuat.');
    }

    const fetchedAt = new Date();
    const cards = parsed.data.cards.map((card, index) => ({
      ...card,
      order: index + 1,
      articles: card.articles.slice(0, 3).filter(article => {
        try {
          const url = new URL(article.url);
          return url.protocol === 'https:' && url.hostname === 'news.google.com' && url.pathname.startsWith('/read/');
        } catch { return false; }
      }),
    })).filter(card => card.articles.length > 0);

    if (!cards.length) throw new Error('Google News tidak mengembalikan card artikel yang valid. Tidak ada snapshot yang disimpan.');

    const db = context.supabase as any;
    const now = fetchedAt.toISOString();
    const { data: snapshot, error: snapshotError } = await db.from('google_news_business_snapshots').insert({
      user_id: context.userId,
      source_url: SOURCE_URL,
      source_name: 'Google News',
      category_name: 'Bisnis',
      fetched_at: now,
      status: 'success',
      total_cards: cards.length,
      extraction_metadata: {
        provider: 'firecrawl_browser',
        page_title: parsed.data.pageTitle ?? null,
        page_heading: parsed.data.heading ?? 'Bisnis',
        scraped_at: now,
        firecrawl_scrape_id: data['metadata']?.['scrapeId'] ?? null,
        credits_used: payload['creditsUsed'] ?? data['metadata']?.['creditsUsed'] ?? null,
        extracted_article_count: cards.reduce((sum, card) => sum + card.articles.length, 0),
      },
    }).select('id').single();
    if (snapshotError || !snapshot) throw new Error(`Gagal menyimpan snapshot: ${snapshotError?.message ?? 'record tidak dikembalikan'}`);

    const cardRows = cards.map(card => ({
      snapshot_id: snapshot.id,
      user_id: context.userId,
      card_order: card.order,
      google_cluster_url: card.moreCoverageUrl ?? null,
      lead_original_title: card.articles[0]?.title ?? null,
    }));
    const { data: savedCards, error: cardsError } = await db.from('google_news_business_cards')
      .insert(cardRows).select('id,card_order');
    if (cardsError || !savedCards) {
      await db.from('google_news_business_snapshots').update({ status: 'partial' }).eq('id', snapshot.id);
      throw new Error(`Snapshot dibuat tetapi penyimpanan card gagal: ${cardsError?.message ?? 'record tidak dikembalikan'}`);
    }

    const articles = cards.flatMap(card => {
      const savedCard = savedCards.find((row: { card_order: number }) => row.card_order === card.order);
      if (!savedCard) return [];
      return card.articles.map((article, index) => ({
        snapshot_id: snapshot.id,
        card_id: savedCard.id,
        user_id: context.userId,
        position: index + 1,
        article_type: index === 0 ? 'google_lead' : 'google_related',
        original_title: article.title,
        original_url: article.url,
        original_publisher: article.publisher ?? null,
        original_published_at: normalizePublishedAt(article.publishedAt, fetchedAt),
        original_image_url: article.imageUrl && /^https:\/\//i.test(article.imageUrl) ? article.imageUrl : null,
        image_url: article.imageUrl && /^https:\/\//i.test(article.imageUrl) ? article.imageUrl : null,
        title: article.title,
        article_url: article.url,
        publisher: article.publisher ?? null,
        published_at: normalizePublishedAt(article.publishedAt, fetchedAt),
      }));
    });

    const { error: articlesError } = await db.from('google_news_business_articles').insert(articles);
    if (articlesError) {
      await db.from('google_news_business_snapshots').update({ status: 'partial' }).eq('id', snapshot.id);
      throw new Error(`Snapshot dan card tersimpan, tetapi artikel gagal disimpan: ${articlesError.message}. Kolom gambar sudah tersedia; periksa format data artikel.`);
    }

    return {
      snapshotId: snapshot.id,
      cardCount: cards.length,
      articleCount: articles.length,
      fetchedAt: now,
      creditsUsed: payload['creditsUsed'] ?? data['metadata']?.['creditsUsed'] ?? null,
    };
  });
