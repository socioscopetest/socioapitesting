import type { SupabaseClient } from '@supabase/supabase-js';

export const INTEGRATION_PROVIDERS = ['socioapi', 'supabase', 'gemini', 'openai', 'decodo', 'apify'] as const;
export type IntegrationProvider = typeof INTEGRATION_PROVIDERS[number];
export type IntegrationMode = 'on' | 'off' | 'paused';

type Db = SupabaseClient<any>;

export async function ensureIntegrationRegistry(db: Db, userId: string) {
  const rows = INTEGRATION_PROVIDERS.map(provider => ({ user_id: userId, provider, mode: 'on' as const }));
  const { error } = await db.from('integration_registry').upsert(rows, { onConflict: 'user_id,provider', ignoreDuplicates: true });
  if (error) throw new Error('Registry integrasi gagal dimuat.');
  const { data, error: readError } = await db.from('integration_registry')
    .select('provider,mode,updated_at')
    .eq('user_id', userId);
  if (readError) throw new Error('Status integrasi gagal dibaca.');
  return data ?? [];
}

export async function assertIntegrationEnabled(db: Db, userId: string, provider: IntegrationProvider, operation = provider) {
  const { data, error } = await db.from('integration_registry')
    .select('mode')
    .eq('user_id', userId)
    .eq('provider', provider)
    .maybeSingle();
  if (error) throw new Error('Kontrol integrasi tidak dapat diverifikasi. Request diblokir demi keamanan.');
  const mode = (data?.mode ?? 'on') as IntegrationMode;
  if (mode !== 'on') {
    const label = mode === 'paused' ? 'dijeda sementara' : 'dinonaktifkan';
    const now = new Date().toISOString();
    await db.from('api_request_activity').insert({
      user_id: userId, provider, operation, status: 'rejected',
      started_at: now, finished_at: now, duration_ms: 0,
      error_code: mode === 'paused' ? 'INTEGRATION_PAUSED' : 'INTEGRATION_OFF',
      error_message: `Integrasi ${provider} sedang ${label}.`,
    });
    throw new Error(`Integrasi ${provider} sedang ${label}. Ubah statusnya dari Dashboard untuk menerima request baru.`);
  }
}

export async function startRequestActivity(
  db: Db,
  userId: string,
  provider: IntegrationProvider,
  operation: string,
  metadata: Record<string, unknown> = {},
) {
  const startedAt = new Date();
  const safeMetadata = Object.fromEntries(Object.entries(metadata).filter(([key]) => !/key|token|secret|password|authorization|prompt|body/i.test(key)));
  const { data, error } = await db.from('api_request_activity').insert({
    user_id: userId,
    provider,
    operation,
    status: 'processing',
    started_at: startedAt.toISOString(),
    metadata: safeMetadata,
  }).select('id').single();
  if (error || !data) throw new Error('Lifecycle request tidak dapat dicatat; request eksternal dibatalkan.');
  return { id: data.id as string, startedAt };
}

export async function finishRequestActivity(
  db: Db,
  userId: string,
  request: { id: string; startedAt: Date },
  result: {
    status: 'completed' | 'failed' | 'timeout' | 'rejected';
    httpStatus?: number | null;
    creditsUsed?: number | null;
    resultCount?: number | null;
    inputTokens?: number | null;
    outputTokens?: number | null;
    errorCode?: string | null;
    errorMessage?: string | null;
    metadata?: Record<string, unknown>;
  },
) {
  const finishedAt = new Date();
  const safeMetadata = result.metadata
    ? Object.fromEntries(Object.entries(result.metadata).filter(([key]) => !/key|token|secret|password|authorization|prompt|body/i.test(key)))
    : undefined;
  const update = {
    status: result.status,
    finished_at: finishedAt.toISOString(),
    duration_ms: Math.max(0, finishedAt.getTime() - request.startedAt.getTime()),
    http_status: result.httpStatus ?? null,
    credits_used: result.creditsUsed ?? null,
    result_count: result.resultCount ?? null,
    input_tokens: result.inputTokens ?? null,
    output_tokens: result.outputTokens ?? null,
    error_code: result.errorCode ?? null,
    error_message: result.errorMessage?.slice(0, 500) ?? null,
    ...(safeMetadata ? { metadata: safeMetadata } : {}),
  };
  const { error } = await db.from('api_request_activity').update(update)
    .eq('id', request.id).eq('user_id', userId);
  if (error) console.error('Unable to finalize request lifecycle:', error.message);
}
