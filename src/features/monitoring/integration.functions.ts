import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

const providerSchema = z.enum(['socioapi', 'supabase', 'gemini', 'openai', 'decodo', 'apify']);
const modeSchema = z.enum(['on', 'off', 'paused']);

export const listIntegrationRegistry = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = context.supabase as any;
    const { ensureIntegrationRegistry } = await import('./integration-registry.server');
    const integrations = await ensureIntegrationRegistry(db, context.userId);
    return { integrations };
  });

export const updateIntegrationMode = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ provider: providerSchema, mode: modeSchema }).parse(input))
  .handler(async ({ data, context }) => {
    if (data.provider === 'supabase' && data.mode !== 'on') {
      throw new Error('Supabase adalah infrastruktur inti dan tidak dapat dinonaktifkan dari Dashboard.');
    }
    const db = context.supabase as any;
    const { error } = await db.from('integration_registry').upsert({
      user_id: context.userId,
      provider: data.provider,
      mode: data.mode,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id,provider' });
    if (error) throw new Error('Perubahan kontrol integrasi gagal disimpan.');
    return { updated: true, provider: data.provider, mode: data.mode };
  });

export const getOperationalDashboard = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = context.supabase as any;
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const [activityResult, metricResult] = await Promise.all([
      db.from('api_request_activity')
        .select('id,provider,operation,status,started_at,finished_at,duration_ms,http_status,credits_used,result_count,error_code,error_message,metadata')
        .eq('user_id', context.userId)
        .order('started_at', { ascending: false })
        .limit(50),
      db.from('api_request_activity')
        .select('id,status,provider,credits_used,duration_ms,result_count,input_tokens,output_tokens')
        .eq('user_id', context.userId)
        .gte('started_at', since)
        .limit(5000),
    ]);
    if (activityResult.error || metricResult.error) throw new Error('Metrik operasional belum dapat dimuat.');
    const rows = metricResult.data ?? [];
    const byProvider = new Map<string, { requests: number; success: number; failed: number; credits: number; durationTotal: number; durationCount: number }>();
    for (const row of rows) {
      const current = byProvider.get(row.provider) ?? { requests: 0, success: 0, failed: 0, credits: 0, durationTotal: 0, durationCount: 0 };
      current.requests += 1;
      if (row.status === 'completed') current.success += 1;
      if (['failed', 'timeout', 'rejected'].includes(row.status)) current.failed += 1;
      if (typeof row.credits_used === 'number') current.credits += row.credits_used;
      if (typeof row.duration_ms === 'number') { current.durationTotal += row.duration_ms; current.durationCount += 1; }
      byProvider.set(row.provider, current);
    }
    const active = (activityResult.data ?? []).filter((row: {status:string}) => ['queued', 'processing'].includes(row.status));
    return {
      activity: activityResult.data ?? [],
      active,
      metrics: {
        window_days: 30,
        total_requests: rows.length,
        successful: rows.filter((row: {status:string}) => row.status === 'completed').length,
        failed: rows.filter((row: {status:string}) => ['failed', 'timeout', 'rejected'].includes(row.status)).length,
        in_progress: rows.filter((row: {status:string}) => ['queued', 'processing'].includes(row.status)).length,
        credits_used: rows.reduce((sum: number, row: {credits_used:number|null}) => sum + (Number(row.credits_used) || 0), 0),
        input_tokens: rows.reduce((sum: number, row: {input_tokens:number|null}) => sum + (Number(row.input_tokens) || 0), 0),
        output_tokens: rows.reduce((sum: number, row: {output_tokens:number|null}) => sum + (Number(row.output_tokens) || 0), 0),
        by_provider: Object.fromEntries(byProvider),
      },
    };
  });
