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
    if (!response.ok || payload?.success === false) {
      const message = typeof payload?.error === 'string' ? payload.error : `HTTP ${response.status}`;
      throw new Error(`Ekstraksi artikel gagal: ${message.slice(0,220)}`);
    }
    const page = (payload?.data ?? payload) as Record<string, any>;
    const metadata = (page?.metadata ?? {}) as Record<string, any>;
    const markdown = typeof page?.markdown === 'string' ? page.markdown : '';
    return {
      url: typeof metadata.sourceURL === 'string' ? metadata.sourceURL : url,
      title: typeof metadata.title === 'string' ? metadata.title.slice(0,1000) : '',
      description: typeof metadata.description === 'string' ? metadata.description.slice(0,3000) : '',
      content: markdown.slice(0,40000),
      publishedAt: typeof metadata.publishedTime === 'string' ? metadata.publishedTime : null,
      imageUrl: typeof metadata.ogImage === 'string' ? metadata.ogImage : null,
      creditsUsed: payload?.creditsUsed ?? page?.creditsUsed ?? null,
    };
  });
