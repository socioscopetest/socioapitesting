import type { SupabaseClient } from '@supabase/supabase-js';

const GEMINI_INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export class GeminiApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly providerMessage: string,
  ) {
    super(message);
    this.name = 'GeminiApiError';
  }
}

export interface GeminiTextOptions {
  prompt: string;
  systemInstruction?: string;
  maxOutputTokens?: number;
  timeoutMs?: number;
  userId?: string;
  registryDb?: SupabaseClient<any>;
}

export interface GeminiTextResult {
  text: string;
  model: string;
}

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as JsonRecord
    : {};
}

export function getGeminiModel(): string {
  const model = process.env['GEMINI_MODEL']?.trim() || DEFAULT_GEMINI_MODEL;
  if (!/^[a-zA-Z0-9._-]{2,100}$/.test(model)) {
    throw new Error('Konfigurasi GEMINI_MODEL tidak valid.');
  }
  return model;
}

export function assertGeminiConfigured(): void {
  getGeminiModel();
  if (!process.env['GEMINI_API_KEY']?.trim()) {
    throw new Error('GEMINI_API_KEY belum dipasang pada environment server.');
  }
}

function extractText(payload: JsonRecord): string {
  if (typeof payload['output_text'] === 'string') return payload['output_text'].trim();

  const textParts: string[] = [];
  const collectContent = (value: unknown) => {
    if (!Array.isArray(value)) return;
    for (const rawPart of value) {
      const part = asRecord(rawPart);
      if (typeof part['text'] === 'string') textParts.push(part['text']);
    }
  };

  const steps = Array.isArray(payload['steps']) ? payload['steps'] : [];
  for (const rawStep of steps) {
    const step = asRecord(rawStep);
    if (step['type'] === 'model_output' || step['type'] === 'output_text') {
      collectContent(step['content']);
      if (typeof step['text'] === 'string') textParts.push(step['text']);
    }
  }
  if (textParts.length) return textParts.join('').trim();

  // Be tolerant of equivalent text-output envelopes returned by API revisions.
  collectContent(payload['output']);
  return textParts.join('').trim();
}

/** Shared, stateless Gemini text generation for server-side application features. */
export async function generateGeminiText(options: GeminiTextOptions): Promise<GeminiTextResult> {
  assertGeminiConfigured();
  const registry = options.userId && options.registryDb
    ? await import('@/features/monitoring/integration-registry.server')
    : null;
  if (registry && options.userId && options.registryDb) {
    await registry.assertIntegrationEnabled(options.registryDb, options.userId, 'gemini', 'generate_text');
  }
  const activity = registry && options.userId && options.registryDb
    ? await registry.startRequestActivity(options.registryDb, options.userId, 'gemini', 'generate_text', { model: getGeminiModel() })
    : null;
  const apiKey = process.env['GEMINI_API_KEY']!.trim();
  const model = getGeminiModel();
  const body: JsonRecord = {
    model,
    input: options.prompt,
    response_format: [{ type: 'text', mime_type: 'application/json' }],
    store: false,
  };
  if (options.systemInstruction?.trim()) body['system_instruction'] = options.systemInstruction.trim();
  if (options.maxOutputTokens) {
    body['generation_config'] = { max_output_tokens: options.maxOutputTokens };
  }

  let response: Response;
  try {
    response = await fetch(GEMINI_INTERACTIONS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(options.timeoutMs ?? 90000),
      cache: 'no-store',
    });
  } catch (cause) {
    const reason = cause instanceof Error ? cause.name : 'unknown';
    if (activity && registry && options.userId && options.registryDb) await registry.finishRequestActivity(options.registryDb, options.userId, activity, { status: cause instanceof Error && cause.name === 'TimeoutError' ? 'timeout' : 'failed', errorCode: 'GEMINI_NETWORK_ERROR', errorMessage: reason });
    throw new Error(`Server tidak dapat menjangkau Gemini Interactions API (${reason}). Coba lagi.`);
  }

  const payload = asRecord(await response.json().catch(() => null));
  if (!response.ok) {
    if (activity && registry && options.userId && options.registryDb) await registry.finishRequestActivity(options.registryDb, options.userId, activity, { status: response.status === 429 ? 'failed' : 'failed', httpStatus: response.status, errorCode: 'GEMINI_HTTP_ERROR', errorMessage: `HTTP ${response.status}` });
    const providerMessage = typeof asRecord(payload['error'])['message'] === 'string'
      ? String(asRecord(payload['error'])['message']).slice(0, 500)
      : `HTTP ${response.status}`;
    const friendlyMessage = response.status === 429
      ? 'Kuota atau batas permintaan Gemini tercapai.'
      : response.status === 401 || response.status === 403
        ? 'Gemini menolak API key. Periksa GEMINI_API_KEY pada environment server.'
        : response.status >= 500
          ? 'Layanan Gemini sedang mengalami gangguan.'
          : `Gemini Interactions API menolak permintaan (HTTP ${response.status}).`;
    throw new GeminiApiError(friendlyMessage, response.status, providerMessage);
  }

  const text = extractText(payload);
  if (!text) {
    if (activity && registry && options.userId && options.registryDb) await registry.finishRequestActivity(options.registryDb, options.userId, activity, { status: 'failed', httpStatus: response.status, errorCode: 'GEMINI_EMPTY_OUTPUT', errorMessage: 'Provider tidak mengembalikan teks.' });
    throw new Error('Gemini Interactions API tidak mengembalikan teks hasil.');
  }
  const usage = asRecord(payload['usage_metadata'] ?? payload['usage']);
  if (activity && registry && options.userId && options.registryDb) await registry.finishRequestActivity(options.registryDb, options.userId, activity, {
    status: 'completed', httpStatus: response.status,
    inputTokens: typeof usage['prompt_token_count'] === 'number' ? usage['prompt_token_count'] : typeof usage['input_tokens'] === 'number' ? usage['input_tokens'] : null,
    outputTokens: typeof usage['candidates_token_count'] === 'number' ? usage['candidates_token_count'] : typeof usage['output_tokens'] === 'number' ? usage['output_tokens'] : null,
    metadata: { model },
  });
  return { text, model };
}
