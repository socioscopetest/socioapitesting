import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { SavedInstagramSearch } from './data';
import { asRecord } from './data';

const filtersSchema = z.object({
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(20),
  platform: z.string().optional(),
  action: z.enum(['search_post','search_profile','request_post','request_reply','request_profile','request_search_groups','request_timeline_group','request_members_group']).optional(),
  keyword: z.string().max(200).optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
});

export const listMonitoringSearches = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => filtersSchema.parse(input ?? {}))
  .handler(async ({ data, context }) => {
    const from = (data.page - 1) * data.pageSize;
    let query = context.supabase
      .from('monitoring_searches')
      .select('id, platform, action, params_json, response_json, http_status, credits_used, result_count, created_at', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, from + data.pageSize - 1);
    if (data.platform) query = query.eq('platform', data.platform);
    if (data.action) query = query.eq('action', data.action);
    if (data.keyword?.trim()) {
      const term = data.keyword.trim().replace(/[,%()]/g, ' ');
      query = query.or(`params_json->>keyword.ilike.%${term}%,params_json->>username.ilike.%${term}%,params_json->>name.ilike.%${term}%,params_json->>source_name.ilike.%${term}%`);
    }
    if (data.dateFrom) query = query.gte('created_at', new Date(`${data.dateFrom}T00:00:00+07:00`).toISOString());
    if (data.dateTo) query = query.lt('created_at', new Date(new Date(`${data.dateTo}T00:00:00+07:00`).getTime() + 86400000).toISOString());
    const { data: rows, error, count } = await query;
    if (error) {
      console.error('Unable to load monitoring search history:', error.message);
      throw new Error('Riwayat pencarian belum dapat dimuat. Silakan coba lagi.');
    }
    return {
      items: (rows ?? []).map((row): SavedInstagramSearch => {
        const payload = asRecord(row.response_json);
        const apiStatus = typeof payload['status_code'] === 'number' ? payload['status_code'] : row.http_status;
        const failed = row.http_status >= 400 || apiStatus >= 400 || payload['status'] === 'error';
        const detail = payload['message'] ?? payload['detail'];
        // The table stores only the raw response, so sync metadata is derived from it.
        const upstreamData = asRecord(payload['data']);
        const jobId = typeof upstreamData['job_id'] === 'string' ? upstreamData['job_id'] : null;
        const upstreamPlatform = typeof upstreamData['platform'] === 'string' ? upstreamData['platform'] : (typeof payload['platform'] === 'string' ? payload['platform'] : null);
        const upstreamUsername = typeof upstreamData['username'] === 'string' ? upstreamData['username'] : null;
        return {
        id: row.id,
        platform: row.platform as SavedInstagramSearch['platform'],
        action: (['search_post','search_profile','request_post','request_reply','request_profile','request_search_groups','request_timeline_group','request_members_group'].includes(row.action) ? row.action : 'search_post') as SavedInstagramSearch['action'],
        params_json: JSON.stringify(row.params_json),
        response_json: JSON.stringify(row.response_json),
        http_status: row.http_status,
        credits_used: row.credits_used,
        result_count: row.result_count,
        created_at: row.created_at,
        sync_status: failed ? 'failed' : 'success',
        error_message: failed ? (typeof detail === 'string' ? detail : detail ? JSON.stringify(detail) : `HTTP ${apiStatus}`).slice(0, 500) : null,
        synced_at: row.created_at,
        updated_at: row.created_at,
        job_id: jobId,
        upstream_platform: upstreamPlatform,
        upstream_username: upstreamUsername,
      }; }),
      total: count ?? 0,
      page: data.page,
      pageSize: data.pageSize,
    };
  });

export const deleteMonitoringSearch = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: deleted, error } = await context.supabase
      .from('monitoring_searches')
      .delete()
      .eq('id', data.id)
      .eq('user_id', context.userId)
      .select('id')
      .maybeSingle();
    if (error) {
      console.error('Unable to delete monitoring search:', error.message);
      throw new Error('Riwayat tidak dapat dihapus. Silakan coba lagi.');
    }
    if (!deleted) throw new Error('Riwayat tidak ditemukan atau Anda tidak memiliki akses.');
    return { deleted: true };
  });
