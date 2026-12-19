import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

function assertPublicHttpsUrl(value: string) {
  const url = new URL(value);
  if (url.protocol !== 'https:') throw new Error('URL berita harus menggunakan HTTPS.');
  const host = url.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':')) {
    throw new Error('Host lokal atau alamat IP langsung tidak diizinkan.');
  }
  return url.toString();
}

/** Fetches article metadata/content on the server; Firecrawl key remains server-only. */
export const fetchDigestArticle = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ url: z.string().url().max(4000) }).parse(input))
  .handler(async ({ data }) => {
    const url = assertPublicHttpsUrl(data.url);
    const apiKey = process.env['FIRECRAWL_API_KEY']?.trim();
    if (!apiKey) throw new Error('FIRECRAWL_API_KEY belum tersedia di environment server.');
    const response = await fetch('https://api.firecrawl.dev/v2/scrape', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ url, formats: ['markdown'], onlyMainContent: true, maxAge: 0, location: { country: 'ID', languages: ['id'] } }),
      signal: AbortSignal.timeout(60000),
      cache: 'no-store',
      redirect: 'manual',
    });
    const payload = await response.json().catch(() => null) as Record<string, any> | null;
    if (!response.ok || payload?.['success'] === false) {
      const message = typeof payload?.['error'] === 'string' ? payload['error'] : `HTTP ${response.status}`;
      throw new Error(`Ekstraksi artikel gagal: ${message.slice(0,220)}`);
    }
    const page = (payload?.['data'] ?? payload) as Record<string, any>;
    const metadata = (page?.['metadata'] ?? {}) as Record<string, any>;
    const markdown = typeof page?.['markdown'] === 'string' ? page['markdown'] : '';
    return {
      url: typeof metadata['sourceURL'] === 'string' ? metadata['sourceURL'] : url,
      title: typeof metadata['title'] === 'string' ? metadata['title'].slice(0,1000) : '',
      description: typeof metadata['description'] === 'string' ? metadata['description'].slice(0,3000) : '',
      content: markdown.slice(0,40000),
      publishedAt: typeof metadata['publishedTime'] === 'string' ? metadata['publishedTime'] : null,
      imageUrl: typeof metadata['ogImage'] === 'string' ? metadata['ogImage'] : null,
      publisher: typeof metadata['ogSiteName'] === 'string' ? metadata['ogSiteName'].slice(0, 300) : typeof metadata['siteName'] === 'string' ? metadata['siteName'].slice(0, 300) : null,
      author: typeof metadata['author'] === 'string' ? metadata['author'].slice(0, 300) : null,
      creditsUsed: payload?.['creditsUsed'] ?? page?.['creditsUsed'] ?? null,
    };
  });


/**
 * Import a previously executed SocioAPI News search into the user's shared
 * Digest Article Pool. The source response is re-read from monitoring_searches
 * server-side; the browser cannot submit or forge article records.
 */
export const importSocioApiSearchToDigestPool = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    searchId: z.string().uuid(),
    validationId: z.string().uuid(),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const db = context.supabase as any;
    const userId = context.userId;

    const [{ data: search, error: searchError }, { data: validation, error: validationError }] = await Promise.all([
      db.from('monitoring_searches')
        .select('id,user_id,platform,action,http_status,response_json')
        .eq('id', data.searchId).eq('user_id', userId).single(),
      db.from('digest_query_validations')
        .select('id,user_id,query_id,category,subtopic,query_expression,window_start,window_end')
        .eq('id', data.validationId).eq('user_id', userId).single(),
    ]);
    if (searchError || !search) throw new Error('Riwayat pencarian SocioAPI tidak ditemukan untuk akun ini.');
    if (validationError || !validation) throw new Error('Catatan validasi query tidak ditemukan untuk akun ini.');
    if (search.platform !== 'news' || search.action !== 'search_post' || search.http_status < 200 || search.http_status >= 300) {
      throw new Error('Hanya hasil SocioAPI News Search Articles yang sukses yang dapat diimpor.');
    }

    const payload = search.response_json && typeof search.response_json === 'object' ? search.response_json as Record<string, unknown> : {};
    const items = Array.isArray(payload['data']) ? payload['data'].filter((item: unknown) => item && typeof item === 'object' && !Array.isArray(item)) as Record<string, unknown>[] : [];
    if (!items.length) return { imported: 0, duplicates: 0, outsideWindow: 0, missingDate: 0, total: 0 };

    const start = new Date(validation.window_start).getTime();
    const end = new Date(validation.window_end).getTime();
    const { parseDigestPublishedDate } = await import('./date-window');
    const registryResult = await db.from('digest_source_domains')
      .select('id,domain,publisher_name,credibility_tier')
      .eq('is_active', true);
    if (registryResult.error) throw new Error('Registry kredibilitas media tidak dapat dibaca.');
    const registry = registryResult.data ?? [];

    const candidates: Record<string, unknown>[] = [];
    let outsideWindow = 0;
    let missingDate = 0;
    for (const item of items) {
      const publishedRaw = item['published_at'] ?? item['publishedAt'] ?? item['published'] ?? item['created_at'] ?? item['date'] ?? item['timestamp'];
      const published = parseDigestPublishedDate(publishedRaw);
      if (!published) { missingDate++; continue; }
      if (published.getTime() < start || published.getTime() > end) { outsideWindow++; continue; }

      const textValue = [item['text'], item['content'], item['description'], item['snippet'], item['summary'], item['body']]
        .find(value => typeof value === 'string' && value.trim()) as string | undefined;
      const titleValue = [item['title'], item['headline'], item['name']]
        .find(value => typeof value === 'string' && value.trim()) as string | undefined;
      const title = (titleValue || textValue || 'Berita SocioAPI').trim().slice(0, 1000);
      const rawUrl = [item['url'], item['article_url'], item['link'], item['source_url'], item['permalink']]
        .find(value => typeof value === 'string' && /^https:\/\//i.test(value.trim())) as string | undefined;
      let articleUrl: string | null = null;
      const domainObject = item['domain'] && typeof item['domain'] === 'object' && !Array.isArray(item['domain']) ? item['domain'] as Record<string, unknown> : {};
      const domainRaw = typeof item['domain'] === 'string' ? item['domain'] : domainObject['domain_name'] ?? domainObject['name'];
      let host = typeof domainRaw === 'string' ? domainRaw.toLowerCase().replace(/^www\./, '') : '';
      if (rawUrl) {
        try {
          const parsed = new URL(rawUrl);
          if (parsed.protocol === 'https:') {
            articleUrl = parsed.toString();
            host = parsed.hostname.toLowerCase().replace(/^www\./, '');
          }
        } catch { /* retain article without a navigable URL when upstream URL is malformed */ }
      }
      const source = item['source'] && typeof item['source'] === 'object' ? item['source'] as Record<string, unknown> : {};
      const publisherRaw = item['publisher'] ?? item['source_name'] ?? source['name'] ?? domainObject['publisher_name'];
      const publisher = typeof publisherRaw === 'string' ? publisherRaw.slice(0, 300) : host || 'SocioAPI News';
      const matched = registry.find((row: any) => host && (host === row.domain || host.endsWith('.' + row.domain)))
        ?? registry.find((row: any) => publisher && row.publisher_name?.toLowerCase() === publisher.toLowerCase())
        ?? null;
      const upstreamId = item['id'] ?? item['event_id'] ?? item['article_id'];
      let dedupeKey = articleUrl ? articleUrl.toLowerCase().replace(/\/$/, '') : upstreamId ? `socioapi:news:${String(upstreamId)}` : `socioapi:news:${validation.query_id}:${title.toLowerCase().replace(/\s+/g, ' ').slice(0, 180)}:${published.toISOString()}`;
      if (dedupeKey.length > 2000) dedupeKey = dedupeKey.slice(0, 2000);
      const image = item['image_url'] ?? item['image'] ?? item['thumbnail'];
      candidates.push({
        user_id: userId,
        source_type: 'socioapi',
        title,
        article_url: articleUrl,
        publisher,
        domain: host || null,
        published_at: published.toISOString(),
        image_url: typeof image === 'string' && /^https:\/\//i.test(image) ? image : null,
        body_text: (textValue || '').slice(0, 40000),
        credibility_tier: matched?.credibility_tier ?? 'unverified',
        domain_registry_id: matched?.id ?? null,
        dedupe_key: dedupeKey,
        raw_payload: {
          ingestion_source: 'socioapi_news_discovery',
          query_validation_id: validation.id,
          query_id: validation.query_id,
          category: validation.category,
          subtopic: validation.subtopic,
          query_expression: validation.query_expression,
          monitoring_search_id: search.id,
          upstream_id: upstreamId ? String(upstreamId) : null,
        },
      });
    }

    if (!candidates.length) return { imported: 0, duplicates: 0, outsideWindow, missingDate, total: items.length };
    const keys = [...new Set(candidates.map(item => String(item['dedupe_key'])))];
    const { data: existing, error: existingError } = await db.from('digest_articles')
      .select('dedupe_key,body_text')
      .eq('user_id', userId)
      .in('dedupe_key', keys);
    if (existingError) throw new Error('Tidak dapat memeriksa duplikat Article Pool.');

    const existingByKey = new Map((existing ?? []).map((row: any) => [row.dedupe_key, row]));
    const uniqueCandidates = [...new Map(candidates.map(item => [String(item['dedupe_key']), item])).values()];
    const rows = uniqueCandidates.map(item => {
      const old = existingByKey.get(String(item['dedupe_key']));
      return {
        ...item,
        body_text: String((old as Record<string, unknown> | undefined)?.['body_text'] ?? '').length > String(item['body_text'] ?? '').length ? (old as Record<string, unknown>)['body_text'] : item['body_text'],
      };
    });
    const { data: saved, error: saveError } = await db.from('digest_articles')
      .upsert(rows, { onConflict: 'user_id,dedupe_key' })
      .select('id,dedupe_key');
    if (saveError) throw new Error('Berita SocioAPI gagal disimpan ke Article Pool.');
    const imported = uniqueCandidates.filter(item => !existingByKey.has(String(item['dedupe_key']))).length;
    return {
      imported,
      duplicates: uniqueCandidates.length - imported,
      outsideWindow,
      missingDate,
      total: items.length,
      saved: saved?.length ?? 0,
    };
  });


/** Extract text from a private uploaded document using Firecrawl's document parsers.
 * The signed URL is generated only after verifying ownership of the intake row.
 */
export const extractDigestUploadedFile = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ intakeId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const db = context.supabase as any;
    const userId = context.userId;
    const { data: row, error: rowError } = await db.from('digest_article_intake')
      .select('id,user_id,edition_id,mime_type,file_name,storage_path')
      .eq('id', data.intakeId).eq('user_id', userId).single();
    if (rowError || !row?.storage_path) throw new Error('File intake tidak ditemukan atau tidak memiliki file.');
    const allowed = new Set([
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'image/jpeg','image/png','image/webp',
    ]);
    if (!allowed.has(row.mime_type)) throw new Error('Tipe file ini tidak memerlukan ekstraksi dokumen.');
    const { data: signed, error: signedError } = await db.storage.from('digest-source-files')
      .createSignedUrl(row.storage_path, 300);
    if (signedError || !signed?.signedUrl) throw new Error('Tidak dapat membuat akses sementara ke file privat.');
    const apiKey = process.env['FIRECRAWL_API_KEY']?.trim();
    if (!apiKey) throw new Error('FIRECRAWL_API_KEY belum tersedia di environment server.');
    const request: Record<string, unknown> = {
      url: signed.signedUrl,
      formats: ['markdown'],
      onlyMainContent: false,
      maxAge: 0,
      timeout: 120000,
    };
    if (row.mime_type === 'application/pdf') {
      request['parsers'] = [{ type: 'pdf', mode: 'auto', maxPages: 100 }, 'image'];
    } else if (row.mime_type.startsWith('image/')) {
      request['parsers'] = ['image'];
    }
    const response = await fetch('https://api.firecrawl.dev/v2/scrape', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(130000),
      cache: 'no-store',
    });
    const payload = await response.json().catch(() => null) as Record<string, any> | null;
    if (!response.ok || payload?.['success'] === false) {
      const message = typeof payload?.['error'] === 'string' ? payload['error'] : `HTTP ${response.status}`;
      throw new Error(`Ekstraksi dokumen gagal: ${message.slice(0, 240)}`);
    }
    const page = (payload?.['data'] ?? payload) as Record<string, any>;
    const markdown = typeof page?.['markdown'] === 'string' ? page['markdown'] : '';
    if (!markdown.trim()) throw new Error('Tidak ada teks yang berhasil diekstrak. Periksa kualitas file atau coba file lain.');
    const metadata = (page?.['metadata'] ?? {}) as Record<string, any>;
    return {
      content: markdown.slice(0, 40000),
      title: typeof metadata['title'] === 'string' && metadata['title'].trim()
        ? metadata['title'].slice(0, 1000)
        : String(row.file_name || 'Dokumen').replace(/\\.[^.]+$/, ''),
      publisher: typeof metadata['ogSiteName'] === 'string' ? metadata['ogSiteName'].slice(0, 300) : '',
      publishedAt: typeof metadata['publishedTime'] === 'string' ? metadata['publishedTime'] : null,
      pageCount: Array.isArray(page?.['pages']) ? page['pages'].length : null,
      creditsUsed: payload?.['creditsUsed'] ?? page?.['creditsUsed'] ?? null,
    };
  });
