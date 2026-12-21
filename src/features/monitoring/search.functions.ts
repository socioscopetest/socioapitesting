import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { Json } from '@/integrations/supabase/types';
import { asRecord, buildPostDetailUrl, buildSearchUrl, creditsUsed, DETAIL_PLATFORMS, getItems } from './data';
import { validatePostDetailInput } from './testing';
import { validateSocioAPIContract } from './testing';

/** One server-only auth header builder shared by billing and every search endpoint. */
function socioAPIHeaders(rawKey: string) {
  const key = rawKey.trim();
  return { Authorization: `Bearer ${key}`, Accept: 'application/json', 'Content-Type': 'application/json' };
}

function upstreamMessage(body: unknown, status: number): string {
  const value = asRecord(body);
  const detail = value['detail'] ?? value['message'];
  if (typeof detail === 'string') return detail.slice(0, 500);
  if (detail !== undefined) return JSON.stringify(detail).slice(0, 500);
  return `SocioAPI merespons HTTP ${status}.`;
}

function redactSensitive(value: unknown): Json {
  if (Array.isArray(value)) return value.map(redactSensitive);
  if (value === null || typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number') return value;
  if (typeof value !== 'object') return null;
  const output: Record<string, Json> = {};
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (/authorization|api.?key|access.?token|refresh.?token|password|secret/i.test(key)) output[key] = '[REDACTED]';
    else output[key] = redactSensitive(child);
  }
  return output;
}

function safeErrorMessage(payload: Record<string, unknown>, status: number) {
  const candidate = payload['message'] ?? payload['detail'];
  const message = typeof candidate === 'string' ? candidate : candidate ? JSON.stringify(candidate) : `HTTP ${status}`;
  return message.slice(0, 500);
}

export const searchSocioAPI = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ platform: z.enum(['tiktok', 'instagram', 'facebook', 'youtube', 'threads', 'twitter', 'news', 'tv', 'radio', 'core']), action: z.enum(['search_post', 'search_profile', 'request_post', 'request_reply', 'request_profile', 'request_search_groups', 'request_timeline_group', 'request_members_group']), params: z.record(z.string(), z.string().max(500)) }).parse(input))
  .handler(async ({ data, context }) => {
    if (data.action.startsWith('request_') && !['tiktok', 'instagram', 'facebook', 'youtube', 'threads', 'twitter'].includes(data.platform)) throw new Error('Endpoint Request hanya tersedia untuk platform media sosial.');
    const contractErrors = validateSocioAPIContract(data.platform, data.action, data.params);
    if (contractErrors.length) throw new Error(contractErrors[0]);
    if (data.action === 'request_post' && !data.params['keyword']?.trim()) throw new Error('Keyword wajib diisi untuk Request Search Post.');

    if (data.action === 'request_reply' && !data.params['url']?.trim()) throw new Error('URL postingan wajib diisi untuk Request Search Reply.');
    if (data.action === 'request_reply' && data.platform === 'twitter') {
      let replyUrl: URL;
      try { replyUrl = new URL(data.params['url']!.trim()); } catch { throw new Error('Masukkan URL postingan X/Twitter yang valid.'); }
      if (replyUrl.protocol !== 'https:' || !['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com', 'mobile.twitter.com'].includes(replyUrl.hostname.toLowerCase()) || !/\/status\/\d+/.test(replyUrl.pathname)) {
        throw new Error('Request Search Reply Twitter hanya menerima URL postingan X/Twitter, contoh: https://x.com/username/status/1234567890.');
      }
    }
    if (data.platform === 'youtube' && data.action === 'request_reply') {
      let replyUrl: URL;
      try { replyUrl = new URL(data.params['url']!.trim()); } catch { throw new Error('Masukkan URL video YouTube yang valid.'); }
      const host = replyUrl.hostname.toLowerCase();
      const validHost = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'].includes(host);
      const videoId = host === 'youtu.be' ? replyUrl.pathname.slice(1) : replyUrl.searchParams.get('v') ?? replyUrl.pathname.match(/^\/(?:shorts|live|embed)\/([^/?]+)/)?.[1];
      if (replyUrl.protocol !== 'https:' || !validHost || !videoId || !/^[A-Za-z0-9_-]{6,}$/.test(videoId)) throw new Error('Request Search Reply YouTube hanya menerima URL video YouTube (watch, shorts, live, embed, atau youtu.be), bukan URL TikTok atau platform lain.');
    }
    if (data.platform === 'threads' && data.action === 'request_reply') {
      let replyUrl: URL;
      try { replyUrl = new URL(data.params['url']!.trim()); } catch { throw new Error('Masukkan URL postingan Threads yang valid.'); }
      const host = replyUrl.hostname.toLowerCase();
      const validHost = ['threads.net', 'www.threads.net', 'threads.com', 'www.threads.com'].includes(host);
      const validPath = /^\/@[A-Za-z0-9._]+\/post\/[A-Za-z0-9_-]+\/?$/.test(replyUrl.pathname) || /^\/t\/[A-Za-z0-9_-]+\/?$/.test(replyUrl.pathname);
      if (replyUrl.protocol !== 'https:' || !validHost || !validPath) throw new Error('Request Search Reply Threads hanya menerima URL postingan Threads, bukan URL TikTok atau platform lain.');
    }

    if (data.action === 'request_profile' && !data.params['username']?.trim()) throw new Error('Username wajib diisi untuk Request Search Profile.');
    if (data.platform === 'facebook' && data.action === 'request_reply') {
      let replyUrl: URL;
      try { replyUrl = new URL(data.params['url']!.trim()); } catch { throw new Error('Masukkan URL postingan Facebook yang valid.'); }
      if (replyUrl.protocol !== 'https:' || !['facebook.com', 'www.facebook.com', 'm.facebook.com', 'fb.watch'].includes(replyUrl.hostname.toLowerCase())) throw new Error('Request Search Reply Facebook hanya menerima URL postingan Facebook, bukan URL TikTok atau platform lain.');
    }
    if (['request_search_groups', 'request_timeline_group', 'request_members_group'].includes(data.action) && data.platform !== 'facebook') throw new Error('Endpoint Group hanya tersedia untuk Facebook.');
    if (data.platform === 'facebook' && data.action === 'request_search_groups' && !data.params['keyword']?.trim()) throw new Error('Keyword wajib diisi untuk Request Search Groups.');
    if (data.platform === 'facebook' && ['request_timeline_group', 'request_members_group'].includes(data.action) && !data.params['target_id']?.trim()) throw new Error('Target ID atau URL grup Facebook wajib diisi.');

    if (data.platform === 'news' && data.action !== 'search_post') throw new Error('News hanya mendukung Search Articles.');
    if ((data.platform === 'tv' || data.platform === 'radio') && data.action !== 'search_post') throw new Error('TV dan Radio hanya mendukung Broadcast Search.');
    const { assertIntegrationEnabled, startRequestActivity, finishRequestActivity } = await import('./integration-registry.server');
    const db = context.supabase as any;
    await assertIntegrationEnabled(db, context.userId, 'socioapi', `${data.platform}.${data.action}`);
    const requestActivity = await startRequestActivity(db, context.userId, 'socioapi', `${data.platform}.${data.action}`, { platform: data.platform, action: data.action });
    const { detectOutboundIP } = await import('./outbound.server');
    const outbound_ip = await detectOutboundIP();
    const persist = async (status: number, rawPayload: Record<string, unknown>) => {
      const payload = redactSensitive(rawPayload) as Record<string, Json>;
      const apiStatus = typeof payload['status_code'] === 'number' ? payload['status_code'] : status;
      const failed = status >= 400 || apiStatus >= 400 || payload['status'] === 'error';
      const { data: saved, error } = await context.supabase.from('monitoring_searches').insert({
        user_id: context.userId,
        platform: data.platform,
        action: data.action,
        params_json: data.params,
        response_json: payload,
        http_status: status,
        credits_used: creditsUsed({ http_status: status, payload }),
        result_count: failed ? 0 : getItems(payload).length,
      }).select('id').single();
      if (error) {
        console.error('Unable to save monitoring search history:', error.message);
        return { id: null as string | null, error: true };
      }
      return { id: saved.id as string | null, error: false };
    };
    const key = process.env['SOCIOAPI_API_KEY']?.trim();
    if (!key) {
      const payload = { status: 'error', status_code: 503, message: 'SocioAPI belum dikonfigurasi di server.' };
      const saved = await persist(503, payload);
      await finishRequestActivity(db, context.userId, requestActivity, { status: 'failed', httpStatus: 503, errorCode: 'SOCIOAPI_NOT_CONFIGURED', errorMessage: String(payload.message) });
      return { http_status: 503, outbound_ip, payloadJSON: JSON.stringify(payload), synced_search_id: saved.id, sync_error: saved.error };
    }
    const url = buildSearchUrl(process.env['SOCIOAPI_BASE_URL'] || 'https://api.socioapi.com', data.platform, data.action, data.params);
    if (url.protocol !== 'https:') throw new Error('SocioAPI memerlukan HTTPS.');
    try {
      const response = await fetch(url, { headers: socioAPIHeaders(key), signal: AbortSignal.timeout(30000), redirect: 'manual' });
      const raw = asRecord(await response.json().catch(() => ({ status: 'error', status_code: response.status, message: 'Respons SocioAPI bukan JSON.' })));
      const payload = asRecord(redactSensitive(raw));
      const payloadJSON = JSON.stringify(payload);
      const saved = await persist(response.status, raw);
      const charged = creditsUsed({ http_status: response.status, payload });
      const resultCount = getItems(payload).length;
      const failed = !response.ok || payload['status'] === 'error';
      await finishRequestActivity(db, context.userId, requestActivity, {
        status: failed ? 'failed' : 'completed',
        httpStatus: response.status,
        creditsUsed: charged,
        resultCount: failed ? 0 : resultCount,
        errorCode: failed ? String(payload['code'] ?? 'SOCIOAPI_HTTP_ERROR') : null,
        errorMessage: failed ? safeErrorMessage(payload, response.status) : null,
      });
      return { http_status: response.status, outbound_ip, payloadJSON, synced_search_id: saved.id, sync_error: saved.error };
    } catch (cause) {
      const timedOut = cause instanceof Error && (cause.name === 'TimeoutError' || cause.name === 'AbortError');
      console.error('SocioAPI upstream request failed:', cause instanceof Error ? { name: cause.name, message: cause.message } : 'Unknown error');
      const status = timedOut ? 504 : 502;
      const payload = {
        status: 'error',
        status_code: status,
        message: timedOut ? 'SocioAPI tidak merespons dalam 30 detik (timeout).' : 'Server tidak dapat menjangkau SocioAPI. Periksa DNS, TLS, jaringan, atau base URL.',
        code: timedOut ? 'SOCIOAPI_TIMEOUT' : 'SOCIOAPI_NETWORK_ERROR',
      };
      const saved = await persist(status, payload);
      await finishRequestActivity(db, context.userId, requestActivity, {
        status: timedOut ? 'timeout' : 'failed',
        httpStatus: status,
        errorCode: timedOut ? 'SOCIOAPI_TIMEOUT' : 'SOCIOAPI_NETWORK_ERROR',
        errorMessage: String(payload.message),
      });
      return { http_status: status, outbound_ip, payloadJSON: JSON.stringify(payload), synced_search_id: saved.id, sync_error: saved.error };
    }
  });


/**
 * Fetches one existing search result's full public post detail.
 * The API key is read only on the server and is never returned to the browser.
 */
export const getSocioAPIPostDetail = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    platform: z.enum(DETAIL_PLATFORMS),
    post_id: z.string().trim().min(1).max(300),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const errors = validatePostDetailInput(data.platform, data.post_id);
    if (errors.length) throw new Error(errors[0]);
    const { assertIntegrationEnabled, startRequestActivity, finishRequestActivity } = await import('./integration-registry.server');
    const db = context.supabase as any;
    await assertIntegrationEnabled(db, context.userId, 'socioapi', 'post_detail');
    const requestActivity = await startRequestActivity(db, context.userId, 'socioapi', 'post_detail', { platform: data.platform });
    const { detectOutboundIP } = await import('./outbound.server');
    const outbound_ip = await detectOutboundIP();
    const key = process.env['SOCIOAPI_API_KEY']?.trim();
    if (!key) {
      const payload = { status: 'error', status_code: 503, message: 'SocioAPI belum dikonfigurasi di server.' };
      await finishRequestActivity(db, context.userId, requestActivity, { status: 'failed', httpStatus: 503, errorCode: 'SOCIOAPI_NOT_CONFIGURED', errorMessage: String(payload.message) });
      return { http_status: 503, outbound_ip, payloadJSON: JSON.stringify(payload) };
    }
    const url = buildPostDetailUrl(process.env['SOCIOAPI_BASE_URL'] || 'https://api.socioapi.com', data.platform, data.post_id);
    if (url.protocol !== 'https:') throw new Error('SocioAPI memerlukan HTTPS.');
    try {
      const response = await fetch(url, {
        headers: socioAPIHeaders(key),
        signal: AbortSignal.timeout(30000),
        redirect: 'manual',
      });
      const raw = asRecord(await response.json().catch(() => ({ message: 'Respons SocioAPI bukan JSON.' })));
      const payload = asRecord(redactSensitive(raw));
      await finishRequestActivity(db, context.userId, requestActivity, { status: response.ok && payload['status'] !== 'error' ? 'completed' : 'failed', httpStatus: response.status, resultCount: getItems(payload).length, errorCode: response.ok ? null : 'SOCIOAPI_HTTP_ERROR', errorMessage: response.ok ? null : safeErrorMessage(payload, response.status) });
      return { http_status: response.status, outbound_ip, payloadJSON: JSON.stringify(payload) };
    } catch (cause) {
      const timedOut = cause instanceof Error && (cause.name === 'TimeoutError' || cause.name === 'AbortError');
      const status = timedOut ? 504 : 502;
      const payload = {
        status: 'error',
        status_code: status,
        message: timedOut ? 'SocioAPI tidak merespons dalam 30 detik (timeout).' : 'Server tidak dapat menjangkau SocioAPI. Periksa DNS, TLS, jaringan, atau base URL.',
        code: timedOut ? 'SOCIOAPI_TIMEOUT' : 'SOCIOAPI_NETWORK_ERROR',
      };
      await finishRequestActivity(db, context.userId, requestActivity, { status: timedOut ? 'timeout' : 'failed', httpStatus: status, errorCode: String(payload.code), errorMessage: String(payload.message) });
      return { http_status: status, outbound_ip, payloadJSON: JSON.stringify(payload) };
    }
  });

/**
 * Checks DNS/TLS/HTTP reachability of the SocioAPI host only.
 * It deliberately sends no API key and does not call a billable API route.
 */
/** Authenticates the server-side Apify token without starting an Actor run. */
export const checkApifyConnection = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const token = process.env['APIFY_API_TOKEN']?.trim();
    if (!token) return { ok: false, message: 'APIFY_API_TOKEN belum dikonfigurasi pada environment server.' };
    try {
      const response = await fetch('https://api.apify.com/v2/users/me', {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(10000),
        redirect: 'manual',
      });
      const body = asRecord(await response.json().catch(() => ({})));
      if (!response.ok) {
        const detail = typeof body['error'] === 'object' && body['error'] !== null
          ? asRecord(body['error'])['message'] : body['message'];
        return { ok: false, http_status: response.status, message: typeof detail === 'string' ? detail.slice(0, 300) : `Apify menolak autentikasi (HTTP ${response.status}).` };
      }
      const data = asRecord(body['data']);
      const username = typeof data['username'] === 'string' ? data['username'] : undefined;
      const plan = typeof data['plan'] === 'string' ? data['plan'] : undefined;
      return { ok: true, http_status: response.status, username, plan, message: 'Token diterima oleh Apify. Tidak ada Actor yang dijalankan.' };
    } catch (cause) {
      const timedOut = cause instanceof Error && (cause.name === 'TimeoutError' || cause.name === 'AbortError');
      return { ok: false, message: timedOut ? 'Pemeriksaan Apify timeout setelah 10 detik.' : 'Server tidak dapat menjangkau endpoint akun Apify.' };
    }
  });

export const checkSocioAPIHost = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const keyConfigured = Boolean(process.env['SOCIOAPI_API_KEY']?.trim());
    const base = process.env['SOCIOAPI_BASE_URL'] || 'https://api.socioapi.com';
    let url: URL;
    try {
      url = new URL(base);
    } catch {
      return { reachable: false, key_configured: keyConfigured, host_status: null, outbound_ip: null, message: 'SOCIOAPI_BASE_URL tidak valid.' };
    }
    if (url.protocol !== 'https:') {
      return { reachable: false, key_configured: keyConfigured, host_status: null, outbound_ip: null, message: 'URL SocioAPI harus menggunakan HTTPS.' };
    }
    const { detectOutboundIP } = await import('./outbound.server');
    const outbound_ip = await detectOutboundIP();
    try {
      // Probe the host root with a safe GET and no Authorization header.
      // This avoids false HTTP 405 responses from servers that do not support HEAD.
      // A 401/403/404 still proves the host answered; it does not verify the API key or endpoint.
      const response = await fetch(url.origin, {
        method: 'GET',
        signal: AbortSignal.timeout(8000),
        redirect: 'manual',
      });
      return {
        reachable: response.status < 500,
        key_configured: keyConfigured,
        host_status: response.status,
        outbound_ip,
        message: response.status < 500
          ? 'Host SocioAPI dapat dijangkau. Kunci API dan endpoint belum diuji.'
          : `Host SocioAPI merespons HTTP ${response.status}.`,
      };
    } catch (cause) {
      const timedOut = cause instanceof Error && (cause.name === 'TimeoutError' || cause.name === 'AbortError');
      return {
        reachable: false,
        key_configured: keyConfigured,
        host_status: null,
        outbound_ip,
        message: timedOut ? 'Pemeriksaan host timeout setelah 8 detik.' : 'Host SocioAPI tidak dapat dijangkau (DNS, TLS, atau jaringan).',
      };
    }
  });


export interface SocioAPIBilling {
  monthly_limit: number;
  current_usage: number;
  remaining_credits: number;
  package_id: number | null;
  package_name: string | null;
  subscription: Record<string, Json> | null;
}

/** Fetches the authenticated SocioAPI account billing snapshot; this endpoint does not run a search. */
export const getSocioAPIBilling = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const key = process.env['SOCIOAPI_API_KEY']?.trim();
    if (!key) return { ok: false as const, http_status: 503, message: 'SOCIOAPI_API_KEY belum dikonfigurasi di server.' };
    const base = (process.env['SOCIOAPI_BASE_URL'] || 'https://api.socioapi.com').replace(/\/+$/, '');
    try {
      const response = await fetch(new URL('/api/v1/auth/me/billing', base), {
        method: 'GET',
        headers: socioAPIHeaders(key),
        signal: AbortSignal.timeout(15000),
        redirect: 'manual',
        cache: 'no-store',
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        return { ok: false as const, http_status: response.status, message: upstreamMessage(body, response.status) };
      }
      if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false as const, http_status: 502, message: 'Format respons billing SocioAPI tidak valid.' };
      const value = body as Record<string, unknown>;
      const finite = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
      if (!finite(value['remaining_credits']) || !finite(value['current_usage']) || !finite(value['monthly_limit'])) {
        return { ok: false as const, http_status: 502, message: 'Respons billing tidak memuat saldo dan pemakaian dalam format angka.' };
      }
      return { ok: true as const, http_status: response.status, billing: {
        monthly_limit: value['monthly_limit'] as number,
        current_usage: value['current_usage'] as number,
        remaining_credits: value['remaining_credits'] as number,
        package_id: finite(value['package_id']) ? value['package_id'] as number : null,
        package_name: typeof value['package_name'] === 'string' ? value['package_name'] : null,
        subscription: value['subscription'] && typeof value['subscription'] === 'object' && !Array.isArray(value['subscription']) ? redactSensitive(value['subscription']) as Record<string, Json> : null,
      }, synced_at: new Date().toISOString() };
    } catch (cause) {
      const timedOut = cause instanceof Error && (cause.name === 'TimeoutError' || cause.name === 'AbortError');
      return { ok: false as const, http_status: timedOut ? 504 : 502, message: timedOut ? 'Pengambilan saldo SocioAPI timeout.' : 'Tidak dapat terhubung ke endpoint billing SocioAPI.' };
    }
  });


/** Opens the authenticated SocioAPI Core SSE stream briefly and returns received events.
 * The API key remains server-only; the client receives only parsed, redacted event data.
 */
export const checkSocioAPIRequestStatus = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ last_event_id: z.string().max(500).optional().default('') }).parse(input))
  .handler(async ({ data }) => {
    const key = process.env['SOCIOAPI_API_KEY']?.trim();
    if (!key) return { ok: false as const, http_status: 503, message: 'SOCIOAPI_API_KEY belum dikonfigurasi di server.', events: [] as Array<{event:string;data:Json;id:string|null}> };
    const base = (process.env['SOCIOAPI_BASE_URL'] || 'https://api.socioapi.com').replace(/\/+$/, '');
    const url = new URL('/api/v1/social-media/stream', base);
    if (data.last_event_id.trim()) url.searchParams.set('last_event_id', data.last_event_id.trim());
    const events: Array<{event:string;data:Json;id:string|null}> = [];
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(url, { method: 'GET', headers: { Authorization: `Bearer ${key}`, Accept: 'text/event-stream', 'Content-Type': 'application/json' }, signal: controller.signal, redirect: 'manual', cache: 'no-store' });
      if (!response.ok) {
        const body = await response.text().catch(() => '');
        let message = body.slice(0, 500);
        try { const parsed = JSON.parse(body) as Record<string, unknown>; if (typeof parsed['message'] === 'string') message = parsed['message']; else if (typeof parsed['detail'] === 'string') message = parsed['detail']; } catch { /* retain bounded response text */ }
        return { ok: false as const, http_status: response.status, message: message || `SocioAPI HTTP ${response.status}`, events };
      }
      const reader = response.body?.getReader();
      if (!reader) return { ok: false as const, http_status: 502, message: 'SocioAPI tidak mengirim stream response.', events };
      const decoder = new TextDecoder();
      let lineBuffer = '';
      let dataLines: string[] = [];
      let eventName = 'message';
      let eventId: string | null = null;
      const dispatch = () => {
        const lineData = dataLines.join('\n');
        if (lineData) {
          let parsed: Json = lineData;
          try { parsed = JSON.parse(lineData); } catch { /* SSE data may be plain text */ }
          events.push({ event: eventName, data: redactSensitive(parsed), id: eventId });
        }
        dataLines = []; eventName = 'message'; eventId = null;
      };
      try {
        while (events.length < 100) {
          const { value, done } = await reader.read();
          if (done) break;
          const lines = (lineBuffer + decoder.decode(value, { stream: true })).split('\n');
          lineBuffer = lines.pop() ?? '';
          for (const rawLine of lines) {
            const line = rawLine.replace(/\r$/, '');
            if (!line) dispatch();
            else if (line.startsWith(':')) continue;
            else if (line.startsWith('event:')) eventName = line.slice(6).trim();
            else if (line.startsWith('id:')) eventId = line.slice(3).trim();
            else if (line.startsWith('data:')) dataLines.push(line.slice(5).replace(/^ /, ''));
          }
        }
        if (dataLines.length) dispatch();
      } catch (cause) {
        if (!(cause instanceof Error && (cause.name === 'AbortError' || cause.name === 'TimeoutError'))) throw cause;
      } finally { await reader.cancel().catch(() => undefined); }
      return { ok: true as const, http_status: response.status, message: events.length ? 'Event stream berhasil dibaca.' : 'Stream terhubung, belum ada event baru dalam 12 detik.', events };
    } catch (cause) {
      const timedOut = cause instanceof Error && (cause.name === 'AbortError' || cause.name === 'TimeoutError');
      return { ok: false as const, http_status: timedOut ? 504 : 502, message: timedOut ? 'Koneksi stream timeout.' : 'Tidak dapat terhubung ke stream SocioAPI.', events };
    } finally { clearTimeout(timeout); }
  });


/** Reads the SSE stream for one specific SocioAPI job. The secret remains server-side. */
export const checkSocioAPIJobStream = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ job_id: z.string().trim().min(1).max(200) }).parse(input))
  .handler(async ({ data }) => {
    const key = process.env['SOCIOAPI_API_KEY']?.trim();
    const emptyEvents: Array<{ event: string; data: Json; id: string | null }> = [];
    if (!key) return { ok: false as const, http_status: 503, message: 'SOCIOAPI_API_KEY belum dikonfigurasi di server.', events: emptyEvents };
    const base = (process.env['SOCIOAPI_BASE_URL'] || 'https://api.socioapi.com').replace(/\/+$/, '');
    const url = new URL(`/api/v1/social-media/job/${encodeURIComponent(data.job_id)}/stream`, base);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    const events: Array<{ event: string; data: Json; id: string | null }> = [];
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: { Authorization: `Bearer ${key}`, Accept: 'text/event-stream' },
        signal: controller.signal,
        redirect: 'manual',
        cache: 'no-store',
      });
      if (!response.ok) {
        const body = await response.text().catch(() => '');
        let message = body.slice(0, 500);
        try {
          const parsed = JSON.parse(body) as Record<string, unknown>;
          if (typeof parsed['message'] === 'string') message = parsed['message'];
          else if (typeof parsed['detail'] === 'string') message = parsed['detail'];
        } catch { /* keep bounded response text */ }
        return { ok: false as const, http_status: response.status, message: message || `SocioAPI HTTP ${response.status}`, events };
      }
      const reader = response.body?.getReader();
      if (!reader) return { ok: false as const, http_status: 502, message: 'SocioAPI tidak mengirim SSE stream.', events };
      const decoder = new TextDecoder();
      let buffer = '';
      let dataLines: string[] = [];
      let eventName = 'message';
      let eventId: string | null = null;
      const dispatch = () => {
        if (dataLines.length) {
          const raw = dataLines.join('\n');
          let parsed: unknown = raw;
          try { parsed = JSON.parse(raw); } catch { /* preserve text payload */ }
          events.push({ event: eventName, data: redactSensitive(parsed), id: eventId });
        }
        dataLines = [];
        eventName = 'message';
        eventId = null;
      };
      try {
        while (events.length < 100) {
          const { value, done } = await reader.read();
          if (done) break;
          const lines = (buffer + decoder.decode(value, { stream: true })).split('\n');
          buffer = lines.pop() ?? '';
          for (const rawLine of lines) {
            const line = rawLine.replace(/\r$/, '');
            if (!line) dispatch();
            else if (line.startsWith(':')) continue;
            else if (line.startsWith('event:')) eventName = line.slice(6).trim() || 'message';
            else if (line.startsWith('id:')) eventId = line.slice(3).trim();
            else if (line.startsWith('data:')) dataLines.push(line.slice(5).replace(/^ /, ''));
          }
        }
        if (dataLines.length) dispatch();
      } catch (cause) {
        if (!(cause instanceof Error && (cause.name === 'AbortError' || cause.name === 'TimeoutError'))) throw cause;
      } finally {
        await reader.cancel().catch(() => undefined);
      }
      return { ok: true as const, http_status: response.status, message: events.length ? 'Stream detail job berhasil dibaca.' : 'Stream terhubung, belum ada event dalam 15 detik.', events };
    } catch (cause) {
      const timedOut = cause instanceof Error && (cause.name === 'AbortError' || cause.name === 'TimeoutError');
      return { ok: false as const, http_status: timedOut ? 504 : 502, message: timedOut ? 'Stream detail job timeout setelah 15 detik.' : 'Tidak dapat terhubung ke stream detail job SocioAPI.', events };
    } finally {
      clearTimeout(timeout);
    }
  });

/** Reads back one saved search owned by the authenticated user for live E2E verification. */
export const verifyMonitoringSearchPersistence = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().trim().min(1).max(100) }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from('monitoring_searches')
      .select('id, platform, action, http_status, credits_used, result_count, created_at, response_json')
      .eq('id', data.id)
      .eq('user_id', context.userId)
      .maybeSingle();
    if (error) {
      console.error('Unable to verify monitoring search persistence:', error.message);
      return { ok: false as const, found: false, message: 'Tidak dapat membaca ulang record dari Supabase.' };
    }
    if (!row) return { ok: true as const, found: false, message: 'Record tidak ditemukan untuk pengguna yang sedang login.' };
    return { ok: true as const, found: true, record: row };
  });


/** Stores Daily Digest query QA separately from production digest editions. */
export const saveDigestQueryValidation = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    query_id: z.string().trim().min(1).max(40),
    category: z.string().trim().min(1).max(120),
    subtopic: z.string().trim().min(1).max(200),
    query_expression: z.string().trim().min(1).max(1000),
    window_start: z.string().datetime(),
    window_end: z.string().datetime(),
    http_status: z.number().int().nullable(),
    api_status: z.string().max(100).nullable(),
    result_count: z.number().int().min(0),
    credits_reported: z.number().nullable(),
    billing_before: z.number().nullable(),
    billing_after: z.number().nullable(),
    billing_delta: z.number().nullable(),
    sample_articles: z.array(z.record(z.string(), z.unknown())).max(20),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const db = context.supabase as any;
    const { data: row, error } = await db.from('digest_query_validations').insert({
      ...data,
      user_id: context.userId,
      relevance_decision: 'pending',
      activation_status: 'disabled',
    }).select('id, query_id, created_at, relevance_decision, activation_status').single();
    if (error) {
      console.error('Unable to save digest query validation:', error.message);
      throw new Error('Hasil validasi tidak dapat disimpan ke database.');
    }
    return { ok: true as const, validation: row };
  });

export const listDigestQueryValidations = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = context.supabase as any;
    const { data, error } = await db.from('digest_query_validations')
      .select('id, query_id, category, subtopic, query_expression, window_start, window_end, http_status, api_status, result_count, credits_reported, billing_before, billing_after, billing_delta, sample_articles, relevance_decision, relevance_notes, activation_status, created_at')
      .eq('user_id', context.userId)
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) throw new Error('Riwayat validasi Daily Digest tidak dapat dibaca.');
    return { validations: data ?? [] };
  });

export const updateDigestQueryValidationDecision = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    id: z.string().uuid(),
    relevance_decision: z.enum(['relevant', 'needs_revision', 'irrelevant']),
    relevance_notes: z.string().max(2000).optional(),
    activation_status: z.enum(['disabled', 'approved']),
  }).parse(input))
  .handler(async ({ data, context }) => {
    if (data.activation_status === 'approved' && data.relevance_decision !== 'relevant') {
      throw new Error('Query hanya dapat diaktifkan setelah keputusan relevansi = relevant.');
    }
    const db = context.supabase as any;
    const { data: row, error } = await db.from('digest_query_validations')
      .update({ relevance_decision: data.relevance_decision, relevance_notes: data.relevance_notes ?? null, activation_status: data.activation_status })
      .eq('id', data.id)
      .eq('user_id', context.userId)
      .select('id, relevance_decision, activation_status')
      .maybeSingle();
    if (error || !row) throw new Error('Keputusan validasi tidak dapat disimpan.');
    return { ok: true as const, validation: row };
  });


/** Database-backed Daily Digest query registry. Registry is shared by authenticated app users. */
const digestQueryInput = z.object({
  id: z.string().trim().min(2).max(40).regex(/^[A-Za-z0-9_-]+$/),
  category: z.string().trim().min(1).max(120),
  subtopic: z.string().trim().min(1).max(200),
  expression: z.string().trim().min(1).max(1000),
  rationale: z.string().trim().max(1000).default(''),
  sort_order: z.number().int().min(1).max(10000),
});

export const listDigestQueries = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = context.supabase as any;
    const { data, error } = await db.from('digest_query_registry')
      .select('id, category, subtopic, expression, rationale, sort_order, is_active, created_at, updated_at')
      .order('category', { ascending: true })
      .order('sort_order', { ascending: true })
      .order('id', { ascending: true });
    if (error) throw new Error('Master query Daily Digest tidak dapat dibaca dari database.');
    return { queries: data ?? [] };
  });

export const createDigestQuery = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => digestQueryInput.parse(input))
  .handler(async ({ data, context }) => {
    const db = context.supabase as any;
    const { data: row, error } = await db.from('digest_query_registry')
      .insert({ ...data, is_active: true })
      .select('id, category, subtopic, expression, rationale, sort_order, is_active')
      .single();
    if (error) {
      console.error('Unable to create digest query:', error.message);
      throw new Error('Subtopik baru tidak dapat disimpan. Pastikan ID query belum digunakan.');
    }
    return { query: row };
  });

export const updateDigestQuery = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => digestQueryInput.omit({ sort_order: true }).extend({ sort_order: z.number().int().min(1).max(10000).optional() }).parse(input))
  .handler(async ({ data, context }) => {
    const db = context.supabase as any;
    const { id, ...changes } = data;
    const { data: row, error } = await db.from('digest_query_registry')
      .update({ ...changes, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select('id, category, subtopic, expression, rationale, sort_order, is_active')
      .maybeSingle();
    if (error || !row) throw new Error('Perubahan query tidak dapat disimpan.');
    return { query: row };
  });

export const setDigestQueryActive = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().trim().min(2).max(40), is_active: z.boolean() }).parse(input))
  .handler(async ({ data, context }) => {
    const db = context.supabase as any;
    const { data: row, error } = await db.from('digest_query_registry')
      .update({ is_active: data.is_active, updated_at: new Date().toISOString() })
      .eq('id', data.id)
      .select('id, is_active')
      .maybeSingle();
    if (error || !row) throw new Error('Status subtopik tidak dapat diperbarui.');
    return { query: row };
  });


/** Persistent per-user status of each Daily Digest subtopic's latest execution. */
export const listDigestQueryExecutionStatuses = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = context.supabase as any;
    const { data, error } = await db.from('digest_query_execution_status')
      .select('query_id, category, subtopic, status, latest_validation_id, last_error, started_at, finished_at, updated_at')
      .eq('user_id', context.userId);
    if (error) throw new Error('Status pemrosesan subtopik tidak dapat dibaca.');
    return { statuses: data ?? [] };
  });

export const updateDigestQueryExecutionStatus = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    query_id: z.string().trim().min(1).max(40),
    category: z.string().trim().min(1).max(120),
    subtopic: z.string().trim().min(1).max(200),
    status: z.enum(['processing', 'completed', 'failed']),
    validation_id: z.string().uuid().nullable().optional(),
    error: z.string().max(2000).nullable().optional(),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const db = context.supabase as any;
    const now = new Date().toISOString();
    const { data: row, error } = await db.from('digest_query_execution_status')
      .upsert({
        user_id: context.userId,
        query_id: data.query_id,
        category: data.category,
        subtopic: data.subtopic,
        status: data.status,
        latest_validation_id: data.validation_id ?? null,
        last_error: data.status === 'failed' ? (data.error ?? 'Proses gagal tanpa detail tambahan.') : null,
        started_at: data.status === 'processing' ? now : undefined,
        finished_at: data.status === 'processing' ? null : now,
        updated_at: now,
      }, { onConflict: 'user_id,query_id' })
      .select('query_id, status, latest_validation_id, last_error, started_at, finished_at, updated_at')
      .single();
    if (error) {
      console.error('Unable to update digest query execution status:', error.message);
      throw new Error('Status pemrosesan subtopik tidak dapat disimpan.');
    }
    return { status: row };
  });


/**
 * Retrieves the current TV/radio source directory from SocioAPI.
 * This is a read-only catalogue request; credentials remain server-side.
 */
export const getSocioAPIRadioSources = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { detectOutboundIP } = await import('./outbound.server');
    const outbound_ip = await detectOutboundIP();
    const key = process.env['SOCIOAPI_API_KEY']?.trim();
    if (!key) {
      const payload = { status: 'error', status_code: 503, message: 'SocioAPI belum dikonfigurasi di server.' };
      return { http_status: 503, outbound_ip, payloadJSON: JSON.stringify(payload) };
    }
    const base = process.env['SOCIOAPI_BASE_URL'] || 'https://api.socioapi.com';
    const url = new URL('/api/v1/transcribe/sources', base);
    if (url.protocol !== 'https:') throw new Error('SocioAPI memerlukan HTTPS.');
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: socioAPIHeaders(key),
        signal: AbortSignal.timeout(30000),
        redirect: 'manual',
      });
      const raw = await response.json().catch(() => ({
        status: 'error',
        status_code: response.status,
        message: 'Respons SocioAPI bukan JSON yang valid.',
      }));
      const payload = redactSensitive(raw);
      return { http_status: response.status, outbound_ip, payloadJSON: JSON.stringify(payload) };
    } catch (cause) {
      const timedOut = cause instanceof Error && (cause.name === 'TimeoutError' || cause.name === 'AbortError');
      const status = timedOut ? 504 : 502;
      const payload = {
        status: 'error',
        status_code: status,
        message: timedOut
          ? 'SocioAPI tidak merespons dalam 30 detik (timeout).'
          : 'Server tidak dapat menjangkau SocioAPI. Periksa DNS, TLS, jaringan, atau base URL.',
      };
      return { http_status: status, outbound_ip, payloadJSON: JSON.stringify(payload) };
    }
  });
