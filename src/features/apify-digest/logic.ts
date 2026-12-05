import { z } from 'zod';

/** Browser-safe Digest Apify rules: validation, Actor input, dedupe, cost and run-state helpers. */
export const APIFY_ACTOR_ID = 'eWUEW5YpCaCBAa0Zs';
export const APIFY_ACTOR_NAME = 'lhotanova/google-news-scraper';
export const APIFY_LANGUAGE = 'ID:id';
export const QA_MAX_ITEMS = 20;

export const environments = ['qa', 'production'] as const;
export type DigestEnvironment = (typeof environments)[number];
export const queryStatuses = ['disabled', 'qa', 'approved'] as const;
export type QueryStatus = (typeof queryStatuses)[number];

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Gunakan format YYYY-MM-DD');

export const runRequestSchema = z.object({
  queryId: z.string().uuid(),
  environment: z.literal('qa', { message: 'Hanya mode QA yang dapat dijalankan saat ini.' }),
  maxItems: z.number().int().min(1).max(QA_MAX_ITEMS),
  dateFrom: isoDate.optional(),
  dateTo: isoDate.optional(),
  openEndedDateRange: z.boolean().default(false),
  confirmCharges: z.literal(true, { message: 'Konfirmasi biaya Apify diperlukan.' }),
}).refine(v => !v.dateFrom || !v.dateTo || v.dateFrom <= v.dateTo, { message: 'dateFrom harus sebelum dateTo', path: ['dateTo'] });
export type RunRequest = z.infer<typeof runRequestSchema>;

/** Dedicated Google News Business topic feed; deliberately has no keyword query. */
export const businessTopicRunSchema = z.object({
  environment: z.literal('qa', { message: 'Hanya mode QA yang dapat dijalankan saat ini.' }),
  maxItems: z.number().int().min(1).max(QA_MAX_ITEMS),
  dateFrom: isoDate.optional(),
  dateTo: isoDate.optional(),
  confirmCharges: z.literal(true, { message: 'Konfirmasi biaya Apify diperlukan.' }),
}).refine(v => !v.dateFrom || !v.dateTo || v.dateFrom <= v.dateTo, { message: 'dateFrom harus sebelum dateTo', path: ['dateTo'] });
export type BusinessTopicRunRequest = z.infer<typeof businessTopicRunSchema>;

export function buildBusinessTopicInput(req: Pick<BusinessTopicRunRequest, 'maxItems' | 'dateFrom' | 'dateTo'>) {
  const input: Record<string, string | number | boolean | string[]> = {
    query: '',
    topics: ['BUSINESS'],
    language: APIFY_LANGUAGE,
    maxItems: Math.min(QA_MAX_ITEMS, Math.max(1, Math.trunc(req.maxItems))),
    fetchArticleDetails: false,
    fetchArticlePage: false,
  };
  if (req.dateFrom) input['dateFrom'] = req.dateFrom;
  if (req.dateTo) input['dateTo'] = req.dateTo;
  return input;
}

export const queryEditSchema = z.object({
  id: z.string().uuid(),
  expression: z.string().trim().min(1).max(500),
  status: z.enum(queryStatuses),
  note: z.string().max(500).default(''),
});

/** Maps a stored query to the Actor's supported input. No `country` field exists on this Actor. */
export function buildActorInput(expression: string, req: Pick<RunRequest, 'maxItems' | 'dateFrom' | 'dateTo' | 'openEndedDateRange'>) {
  const input: Record<string, string | number | boolean> = {
    query: expression,
    language: APIFY_LANGUAGE,
    maxItems: Math.min(QA_MAX_ITEMS, Math.max(1, Math.trunc(req.maxItems))),
    fetchArticleDetails: false,
    fetchArticlePage: false,
  };
  if (req.openEndedDateRange) input['openEndedDateRange'] = '7d';
  else {
    if (req.dateFrom) input['dateFrom'] = req.dateFrom;
    if (req.dateTo) input['dateTo'] = req.dateTo;
  }
  return input;
}

/** Throws when a read/write targets anything other than the requested environment. */
export function assertEnvironment<T extends { environment: string }>(rows: T[], env: DigestEnvironment): T[] {
  for (const row of rows) if (row.environment !== env) throw new Error(`Data ${row.environment} tidak boleh dicampur dengan ${env}.`);
  return rows;
}

const trackingParams = /^(utm_|fbclid$|gclid$|oc$|ved$|usg$|ref$|ceid$|hl$|gl$)/i;
export function normalizeUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    url.hash = '';
    url.hostname = url.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    url.protocol = 'https:';
    const kept = [...url.searchParams.entries()].filter(([k]) => !trackingParams.test(k)).sort(([a], [b]) => a.localeCompare(b));
    url.search = '';
    for (const [k, v] of kept) url.searchParams.append(k, v);
    let text = url.toString();
    if (text.endsWith('/') && url.pathname !== '/') text = text.slice(0, -1);
    return text;
  } catch { return null; }
}

/** Deterministic key: guid first, then canonical publisher URL, then Google News link, then title+source. */
export function dedupeKey(item: Record<string, unknown>): string {
  const guid = typeof item['guid'] === 'string' ? item['guid'].trim() : '';
  if (guid) return `guid:${guid}`;
  const url = normalizeUrl(item['loadedUrl']) ?? normalizeUrl(item['link']);
  if (url) return `url:${url}`;
  const title = String(item['title'] ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  return `title:${title}|${String(item['source'] ?? '').trim().toLowerCase()}`;
}

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
export function mapArticle(item: Record<string, unknown>) {
  const published = str(item['publishedAt']);
  const date = published ? new Date(published) : null;
  return {
    dedupe_key: dedupeKey(item),
    guid: str(item['guid']),
    title: str(item['title']) ?? '',
    source: str(item['source']),
    source_url: str(item['sourceUrl']),
    published_at: date && !Number.isNaN(date.getTime()) ? date.toISOString() : null,
    publisher_url: str(item['loadedUrl']),
    google_news_url: str(item['link']) ?? str(item['rssLink']),
    image_url: str(item['image']),
  };
}

/** Splits a batch into new and duplicate items, also collapsing duplicates inside the batch. */
export function partitionDuplicates<T extends { dedupe_key: string }>(items: T[], existingKeys: Set<string>) {
  const seen = new Set(existingKeys);
  const fresh: T[] = []; const duplicates: T[] = [];
  for (const item of items) { if (seen.has(item.dedupe_key)) duplicates.push(item); else { seen.add(item.dedupe_key); fresh.push(item); } }
  return { fresh, duplicates };
}

/** Actual cost reported by Apify for a run; null when Apify did not report it (never estimated). */
export function parseRunCost(run: Record<string, unknown>): number | null {
  for (const key of ['usageTotalUsd', 'usageUsd']) {
    const value = run[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) return Number(value);
    if (value && typeof value === 'object') {
      const total = Object.values(value as Record<string, unknown>).filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
      if (key === 'usageUsd' && total.length) return total.reduce((a, b) => a + b, 0);
    }
  }
  return null;
}

export const runStatuses = ['READY', 'RUNNING', 'SUCCEEDED', 'FAILED', 'TIMING-OUT', 'TIMED-OUT', 'ABORTING', 'ABORTED'] as const;
export type RunStatus = (typeof runStatuses)[number];
const terminal = new Set<RunStatus>(['SUCCEEDED', 'FAILED', 'TIMED-OUT', 'ABORTED']);
export const isTerminal = (s: string) => terminal.has(s as RunStatus);

/** Terminal states never move back; unknown upstream statuses keep the current state. */
export function nextRunState(current: string, incoming: unknown): RunStatus {
  const cur = (runStatuses as readonly string[]).includes(current) ? (current as RunStatus) : 'READY';
  if (terminal.has(cur)) return cur;
  if (typeof incoming !== 'string' || !(runStatuses as readonly string[]).includes(incoming)) return cur;
  if (incoming === 'READY' && cur !== 'READY') return cur;
  return incoming as RunStatus;
}

/** Simple deterministic keyword match (not AI): an article joins a cluster when its title contains any keyword. */
export function matchClusters(title: string, clusters: Array<{ id: string; keywords: string[] }>): string[] {
  const text = title.toLowerCase();
  return clusters.filter(c => c.keywords.some(k => k.trim() && text.includes(k.trim().toLowerCase()))).map(c => c.id);
}
