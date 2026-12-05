import { asRecord } from '@/features/monitoring/data';

const APIFY_BASE = 'https://api.apify.com/v2';

/** Server-only Apify call; the token never leaves the server and errors carry no secrets. */
export async function apifyRequest(path: string, init: { method?: 'GET' | 'POST'; body?: unknown; timeoutMs?: number } = {}) {
  const token = process.env['APIFY_API_TOKEN']?.trim();
  if (!token) throw new Error('APIFY_API_TOKEN belum dikonfigurasi pada environment server.');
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
    throw new Error(timedOut ? 'Permintaan ke Apify timeout.' : 'Server tidak dapat menjangkau Apify.');
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const err = asRecord(asRecord(body)['error']);
    const message = typeof err['message'] === 'string' ? err['message'].slice(0, 300) : `HTTP ${response.status}`;
    console.error(`Apify request failed [${response.status}] ${path}: ${message}`);
    throw new Error(`Apify menolak permintaan (HTTP ${response.status}): ${message}`);
  }
  return body;
}
