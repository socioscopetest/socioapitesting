import { asRecord } from '@/features/monitoring/data';
import type { SupabaseClient } from '@supabase/supabase-js';

const APIFY_BASE = 'https://api.apify.com/v2';

/** Server-only Apify call; the token never leaves the server and errors carry no secrets. */
export async function apifyRequest(path: string, init: { method?: 'GET' | 'POST'; body?: unknown; timeoutMs?: number; userId?: string; registryDb?: SupabaseClient<any> } = {}) {
  const registry = init.userId && init.registryDb
    ? await import('@/features/monitoring/integration-registry.server')
    : null;
  if (registry && init.userId && init.registryDb) await registry.assertIntegrationEnabled(init.registryDb, init.userId, 'apify', path.split('?')[0] ?? path);
  const activity = registry && init.userId && init.registryDb
    ? await registry.startRequestActivity(init.registryDb, init.userId, 'apify', path.split('?')[0] ?? path, { method: init.method ?? 'GET' })
    : null;
  const token = process.env['APIFY_API_TOKEN']?.trim();
  if (!token) {
    if (activity && registry && init.userId && init.registryDb) await registry.finishRequestActivity(init.registryDb, init.userId, activity, { status: 'failed', errorCode: 'APIFY_NOT_CONFIGURED', errorMessage: 'APIFY_API_TOKEN belum dikonfigurasi.' });
    throw new Error('APIFY_API_TOKEN belum dikonfigurasi pada environment server.');
  }
  let response: Response;
  try {
    response = await fetch(`${APIFY_BASE}${path}`, {
      method: init.method ?? 'GET',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
      ...(init.body ? { body: JSON.stringify(init.body) } : {}),
      signal: AbortSignal.timeout(init.timeoutMs ?? 20000),
      redirect: 'manual',
    });
  } catch (cause) {
    const timedOut = cause instanceof Error && (cause.name === 'TimeoutError' || cause.name === 'AbortError');
    if (activity && registry && init.userId && init.registryDb) await registry.finishRequestActivity(init.registryDb, init.userId, activity, { status: timedOut ? 'timeout' : 'failed', errorCode: timedOut ? 'APIFY_TIMEOUT' : 'APIFY_NETWORK_ERROR', errorMessage: timedOut ? 'Timeout' : 'Network error' });
    throw new Error(timedOut ? 'Permintaan ke Apify timeout.' : 'Server tidak dapat menjangkau Apify.');
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const err = asRecord(asRecord(body)['error']);
    if (activity && registry && init.userId && init.registryDb) await registry.finishRequestActivity(init.registryDb, init.userId, activity, { status: 'failed', httpStatus: response.status, errorCode: 'APIFY_HTTP_ERROR', errorMessage: `HTTP ${response.status}` });
    const message = typeof err['message'] === 'string' ? err['message'].slice(0, 300) : `HTTP ${response.status}`;
    console.error(`Apify request failed [${response.status}] ${path}: ${message}`);
    throw new Error(`Apify menolak permintaan (HTTP ${response.status}): ${message}`);
  }
  if (activity && registry && init.userId && init.registryDb) await registry.finishRequestActivity(init.registryDb, init.userId, activity, { status: 'completed', httpStatus: response.status });
  return body;
}
