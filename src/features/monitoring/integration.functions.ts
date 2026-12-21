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
    let capacity: { database_bytes: number; storage_bytes: number; storage_objects: number } | null = null;
    try {
      const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
      const { data, error } = await (supabaseAdmin as any).rpc('get_project_capacity');
      if (!error && data && typeof data === 'object') {
        const value = data as Record<string, unknown>;
        if (typeof value['database_bytes'] === 'number' && typeof value['storage_bytes'] === 'number' && typeof value['storage_objects'] === 'number') {
          capacity = { database_bytes: value['database_bytes'], storage_bytes: value['storage_bytes'], storage_objects: value['storage_objects'] };
        }
      }
    } catch (error) {
      console.warn('Supabase capacity snapshot unavailable:', error instanceof Error ? error.message : 'unknown');
    }
    const [activityResult, metricResult] = await Promise.all([
      db.from('api_request_activity')
        .select('id,provider,operation,status,started_at,finished_at,duration_ms,http_status,credits_used,result_count,error_code,error_message,metadata')
        .eq('user_id', context.userId)
        .order('started_at', { ascending: false })
        .limit(50),
      db.from('operational_request_metrics')
        .select('provider,total_requests,successful,failed,in_progress,credits_used,input_tokens,output_tokens,result_count,average_duration_ms')
        .eq('user_id', context.userId),
    ]);
    if (activityResult.error || metricResult.error) throw new Error('Metrik operasional belum dapat dimuat.');
    const rows = metricResult.data ?? [];
    const byProvider = Object.fromEntries(rows.map((row: any) => [row.provider, {
      requests: Number(row.total_requests) || 0,
      success: Number(row.successful) || 0,
      failed: Number(row.failed) || 0,
      credits: Number(row.credits_used) || 0,
      averageDurationMs: Number(row.average_duration_ms) || 0,
    }]));
    const active = (activityResult.data ?? []).filter((row: {status:string}) => ['queued', 'processing'].includes(row.status));
    return {
      activity: activityResult.data ?? [],
      active,
      capacity,
      metrics: {
        window_days: 30,
        total_requests: rows.reduce((sum: number, row: any) => sum + (Number(row.total_requests) || 0), 0),
        successful: rows.reduce((sum: number, row: any) => sum + (Number(row.successful) || 0), 0),
        failed: rows.reduce((sum: number, row: any) => sum + (Number(row.failed) || 0), 0),
        in_progress: rows.reduce((sum: number, row: any) => sum + (Number(row.in_progress) || 0), 0),
        credits_used: rows.reduce((sum: number, row: any) => sum + (Number(row.credits_used) || 0), 0),
        input_tokens: rows.reduce((sum: number, row: any) => sum + (Number(row.input_tokens) || 0), 0),
        output_tokens: rows.reduce((sum: number, row: any) => sum + (Number(row.output_tokens) || 0), 0),
        by_provider: byProvider,
      },
    };
  });
