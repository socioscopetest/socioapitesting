import type { SupabaseClient } from '@supabase/supabase-js';

const OPENAI_RESPONSES_URL = 'https://api.openai.com/v1/responses';
export const DEFAULT_OPENAI_MODEL = 'gpt-6.3-astra';

export class OpenAIApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly providerMessage: string,
  ) {
    super(message);
    this.name = 'OpenAIApiError';
  }
}

export interface OpenAIJsonOptions {
  prompt: string;
  systemInstruction: string;
  schemaName: string;
  schema: Record<string, unknown>;
  maxOutputTokens?: number;
  timeoutMs?: number;
  userId?: string;
  registryDb?: SupabaseClient<any>;
}

export interface OpenAIJsonResult<T = unknown> {
  data: T;
  model: string;
}

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as JsonRecord
    : {};
}

export function getOpenAIModel(): string {
  const model = process.env['OPENAI_MODEL']?.trim() || DEFAULT_OPENAI_MODEL;
  if (!/^[a-zA-Z0-9._-]{2,100}$/.test(model)) {
    throw new Error('Konfigurasi OPENAI_MODEL tidak valid.');
  }
  return model;
}

export function assertOpenAIConfigured(): void {
  getOpenAIModel();
  if (!process.env['OPENAI_API_KEY']?.trim()) {
    throw new Error('OPENAI_API_KEY belum dipasang pada environment server.');
  }
}

/** Server-only, stateless JSON generation through the OpenAI Responses API. */
export async function generateOpenAIJson<T = unknown>(
  options: OpenAIJsonOptions,
): Promise<OpenAIJsonResult<T>> {
  assertOpenAIConfigured();
  const registry = options.userId && options.registryDb
    ? await import('@/features/monitoring/integration-registry.server')
    : null;
  if (registry && options.userId && options.registryDb) {
    await registry.assertIntegrationEnabled(options.registryDb, options.userId, 'openai', 'generate_json');
  }
  const activity = registry && options.userId && options.registryDb
    ? await registry.startRequestActivity(options.registryDb, options.userId, 'openai', 'generate_json', { model: getOpenAIModel(), schema: options.schemaName })
    : null;
  const apiKey = process.env['OPENAI_API_KEY']!.trim();
  const model = getOpenAIModel();
  let response: Response;

  try {
    response = await fetch(OPENAI_RESPONSES_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        instructions: options.systemInstruction,
        input: options.prompt,
        max_output_tokens: options.maxOutputTokens ?? 4096,
        store: false,
        text: {
          format: {
            type: 'json_schema',
            name: options.schemaName,
            strict: true,
            schema: options.schema,
          },
        },
      }),
      signal: AbortSignal.timeout(options.timeoutMs ?? 90000),
      cache: 'no-store',
    });
  } catch (cause) {
    const reason = cause instanceof Error ? cause.name : 'unknown';
    if (activity && registry && options.userId && options.registryDb) await registry.finishRequestActivity(options.registryDb, options.userId, activity, { status: cause instanceof Error && cause.name === 'TimeoutError' ? 'timeout' : 'failed', errorCode: 'OPENAI_NETWORK_ERROR', errorMessage: reason });
    throw new Error(`Server tidak dapat menjangkau OpenAI Responses API (${reason}). Coba lagi.`);
  }

  const payload = asRecord(await response.json().catch(() => null));
  if (!response.ok) {
    if (activity && registry && options.userId && options.registryDb) await registry.finishRequestActivity(options.registryDb, options.userId, activity, { status: 'failed', httpStatus: response.status, errorCode: 'OPENAI_HTTP_ERROR', errorMessage: `HTTP ${response.status}` });
    const providerMessage = typeof asRecord(payload['error'])['message'] === 'string'
      ? String(asRecord(payload['error'])['message']).slice(0, 500)
      : `HTTP ${response.status}`;
    const friendlyMessage = response.status === 429
      ? 'Batas permintaan atau kuota OpenAI API tercapai.'
      : response.status === 401 || response.status === 403
        ? 'OpenAI menolak API key. Periksa OPENAI_API_KEY pada environment server.'
        : response.status >= 500
          ? 'Layanan OpenAI sedang mengalami gangguan.'
          : `OpenAI Responses API menolak permintaan (HTTP ${response.status}).`;
    throw new OpenAIApiError(friendlyMessage, response.status, providerMessage);
  }

  const status = payload['status'];
  if (status !== 'completed') {
    const details = typeof payload['incomplete_details'] === 'object'
      ? String(asRecord(payload['incomplete_details'])['reason'] ?? 'unknown')
      : String(status ?? 'unknown');
    if (activity && registry && options.userId && options.registryDb) await registry.finishRequestActivity(options.registryDb, options.userId, activity, { status: 'failed', httpStatus: response.status, errorCode: 'OPENAI_INCOMPLETE', errorMessage: details });
    throw new Error(`OpenAI belum menyelesaikan generasi (status: ${details}). Coba lagi.`);
  }

  const output = Array.isArray(payload['output']) ? payload['output'] : [];
  const outputParts = output.flatMap(item => {
    const message = asRecord(item);
    return message['type'] === 'message' && Array.isArray(message['content'])
      ? message['content']
      : [];
  });
  const outputText = typeof payload['output_text'] === 'string'
    ? payload['output_text'].trim()
    : outputParts
      .filter(part => asRecord(part)['type'] === 'output_text')
      .map(part => String(asRecord(part)['text'] ?? ''))
      .join('')
      .trim();
  if (!outputText) {
    if (activity && registry && options.userId && options.registryDb) await registry.finishRequestActivity(options.registryDb, options.userId, activity, { status: 'failed', httpStatus: response.status, errorCode: 'OPENAI_EMPTY_OUTPUT', errorMessage: 'Provider tidak mengembalikan teks.' });
    const refusal = outputParts.find(part => asRecord(part)['type'] === 'refusal');
    if (refusal) throw new Error('OpenAI menolak membuat naskah dari permintaan ini.');
    throw new Error('OpenAI Responses API tidak mengembalikan teks hasil.');
  }

  let data: T;
  try {
    data = JSON.parse(outputText) as T;
  } catch {
    if (activity && registry && options.userId && options.registryDb) await registry.finishRequestActivity(options.registryDb, options.userId, activity, { status: 'failed', httpStatus: response.status, errorCode: 'OPENAI_INVALID_JSON', errorMessage: 'Provider mengembalikan JSON tidak valid.' });
    throw new Error('OpenAI mengembalikan JSON yang tidak dapat dibaca.');
  }
  const actualModel = typeof payload['model'] === 'string' ? payload['model'] : model;
  const usage = asRecord(payload['usage']);
  if (activity && registry && options.userId && options.registryDb) await registry.finishRequestActivity(options.registryDb, options.userId, activity, {
    status: 'completed', httpStatus: response.status,
    inputTokens: typeof usage['input_tokens'] === 'number' ? usage['input_tokens'] : null,
    outputTokens: typeof usage['output_tokens'] === 'number' ? usage['output_tokens'] : null,
    metadata: { model: actualModel },
  });
  return { data, model: actualModel };
}
