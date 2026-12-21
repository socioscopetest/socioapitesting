import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { Json } from '@/integrations/supabase/types';
import { asRecord } from '@/features/monitoring/data';
import { digestQueryRegistry } from '@/features/digest/query-registry';
import { apifyRequest } from './apify.server';
import {
  APIFY_ACTOR_ID, APIFY_ACTOR_NAME, buildActorInput, buildBusinessTopicInput, businessTopicRunSchema, isTerminal, mapArticle, nextRunState,
  parseRunCost, partitionDuplicates, queryEditSchema, runRequestSchema,
} from './logic';

type JsonObj = { [key: string]: Json };
const str = (v: unknown) => (typeof v === 'string' ? v : null);

/** Copies the Daily Digest registry into the user's Apify query table as disabled rows; existing rows are untouched. */
export const seedApifyQueries = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const rows = digestQueryRegistry.map(q => ({
      user_id: context.userId, query_key: q.id, category: q.category, subtopic: q.subtopic,
      expression: q.expression, rationale: q.rationale, status: 'disabled',
    }));
    const { error, count } = await context.supabase.from('apify_digest_queries')
      .upsert(rows, { onConflict: 'user_id,query_key', ignoreDuplicates: true, count: 'exact' });
    if (error) throw new Error(`Gagal menyalin registry: ${error.message}`);
    return { total: rows.length, inserted: count ?? 0 };
  });

export const updateApifyQuery = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => queryEditSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { data: current, error: readError } = await context.supabase.from('apify_digest_queries')
      .select('id,status').eq('id', data.id).eq('user_id', context.userId).single();
    if (readError || !current) throw new Error('Query tidak ditemukan.');
    const { error } = await context.supabase.from('apify_digest_queries')
      .update({ expression: data.expression, status: data.status, updated_at: new Date().toISOString() })
      .eq('id', data.id).eq('user_id', context.userId);
    if (error) throw new Error(`Gagal menyimpan query: ${error.message}`);
    await context.supabase.from('apify_digest_query_validations').insert({
      user_id: context.userId, query_id: data.id, from_status: current.status, to_status: data.status,
      expression: data.expression, note: data.note,
    });
    return { ok: true };
  });

/** Starts one QA Actor run after explicit user confirmation. Production is rejected by schema and RLS. */
export const startApifyQaRun = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => runRequestSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { data: query, error } = await context.supabase.from('apify_digest_queries')
      .select('id,expression,status').eq('id', data.queryId).eq('user_id', context.userId).single();
    if (error || !query) throw new Error('Query tidak ditemukan.');
    if (query.status === 'disabled') throw new Error('Query masih disabled. Ubah ke status QA sebelum menjalankan uji.');
    const input = buildActorInput(query.expression, data);
    const body = asRecord(asRecord(await apifyRequest(`/acts/${APIFY_ACTOR_ID}/runs?maxItems=${input['maxItems']}`, { method: 'POST', body: input, userId: context.userId, registryDb: context.supabase }))['data']);
    const status = nextRunState('READY', body['status']);
    const { data: saved, error: saveError } = await context.supabase.from('apify_digest_runs').insert({
      user_id: context.userId, query_id: query.id, environment: 'qa', apify_run_id: str(body['id']),
      actor_id: APIFY_ACTOR_ID, actor_name: APIFY_ACTOR_NAME, dataset_id: str(body['defaultDatasetId']),
      status, input: input as JsonObj, started_at: str(body['startedAt']), status_message: str(body['statusMessage']),
    }).select('id').single();
    if (saveError) throw new Error(`Run dimulai di Apify (${str(body['id'])}) tetapi gagal disimpan: ${saveError.message}`);
    return { id: saved.id, status };
  });


/** Starts a QA-only scrape of Google's official Business topic; no keyword registry row is involved. */
export const startApifyBusinessTopicQaRun = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => businessTopicRunSchema.parse(d))
  .handler(async ({ data, context }) => {
    const input = buildBusinessTopicInput(data);
    const body = asRecord(asRecord(await apifyRequest(`/acts/${APIFY_ACTOR_ID}/runs?maxItems=${input['maxItems']}`, { method: 'POST', body: input }))['data']);
    const status = nextRunState('READY', body['status']);
    const { data: saved, error: saveError } = await context.supabase.from('apify_digest_runs').insert({
      user_id: context.userId, query_id: null, environment: 'qa', apify_run_id: str(body['id']),
      actor_id: APIFY_ACTOR_ID, actor_name: APIFY_ACTOR_NAME, dataset_id: str(body['defaultDatasetId']),
      status, input: input as JsonObj, started_at: str(body['startedAt']), status_message: str(body['statusMessage']),
    }).select('id').single();
    if (saveError) throw new Error(`Run dimulai di Apify (${str(body['id'])}) tetapi gagal disimpan: ${saveError.message}`);
    return { id: saved.id, status };
  });

const runIdSchema = z.object({ runId: z.string().uuid() });

export const refreshApifyRun = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => runIdSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { data: run, error } = await context.supabase.from('apify_digest_runs')
      .select('id,apify_run_id,status,environment').eq('id', data.runId).eq('user_id', context.userId).eq('environment', 'qa').single();
    if (error || !run?.apify_run_id) throw new Error('Run QA tidak ditemukan.');
    const remote = asRecord(asRecord(await apifyRequest(`/actor-runs/${encodeURIComponent(run.apify_run_id)}`, { userId: context.userId, registryDb: context.supabase }))['data']);
    const status = nextRunState(run.status, remote['status']);
    const stats = asRecord(remote['stats']);
    const update = {
      status, dataset_id: str(remote['defaultDatasetId']), started_at: str(remote['startedAt']), finished_at: str(remote['finishedAt']),
      status_message: str(remote['statusMessage']), stats: stats as JsonObj, usage: asRecord(remote['usage']) as JsonObj,
      cost_usd: parseRunCost(remote), error_message: status === 'FAILED' || status === 'TIMED-OUT' || status === 'ABORTED' ? (str(remote['statusMessage']) ?? status) : null,
      updated_at: new Date().toISOString(),
    };
    const { error: updateError } = await context.supabase.from('apify_digest_runs').update(update).eq('id', run.id).eq('user_id', context.userId);
    if (updateError) throw new Error(`Gagal memperbarui run: ${updateError.message}`);
    return { status, terminal: isTerminal(status), cost_usd: update.cost_usd };
  });

/** Pulls the succeeded run's dataset once and stores deduplicated QA articles. */
export const importApifyRunDataset = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => runIdSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { data: run, error } = await context.supabase.from('apify_digest_runs')
      .select('id,query_id,dataset_id,status,imported_at,inserted_count,duplicate_count').eq('id', data.runId).eq('user_id', context.userId).eq('environment', 'qa').single();
    if (error || !run) throw new Error('Run QA tidak ditemukan.');
    if (run.status !== 'SUCCEEDED' || !run.dataset_id) throw new Error('Dataset hanya bisa diambil setelah run SUCCEEDED.');
    if (run.imported_at) return { inserted: run.inserted_count, duplicates: run.duplicate_count, already: true };
    const items = await apifyRequest(`/datasets/${encodeURIComponent(run.dataset_id)}/items?clean=true&format=json&limit=100`, { userId: context.userId, registryDb: context.supabase });
    const raw = (Array.isArray(items) ? items : []).map(asRecord);
    const mapped = raw.map(item => ({ ...mapArticle(item), raw: item as JsonObj }));
    const keys = mapped.map(m => m.dedupe_key);
    const { data: existing } = keys.length
      ? await context.supabase.from('apify_digest_articles').select('dedupe_key').eq('user_id', context.userId).eq('environment', 'qa').in('dedupe_key', keys)
      : { data: [] as { dedupe_key: string }[] };
    const { fresh, duplicates } = partitionDuplicates(mapped, new Set((existing ?? []).map(e => e.dedupe_key)));
    if (fresh.length) {
      const { error: insertError } = await context.supabase.from('apify_digest_articles').upsert(
        fresh.map(a => ({ ...a, user_id: context.userId, environment: 'qa', run_id: run.id, query_id: run.query_id })),
        { onConflict: 'user_id,environment,dedupe_key', ignoreDuplicates: true },
      );
      if (insertError) throw new Error(`Gagal menyimpan artikel: ${insertError.message}`);
    }
    await context.supabase.from('apify_digest_runs').update({
      item_count: raw.length, inserted_count: fresh.length, duplicate_count: duplicates.length,
      imported_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    }).eq('id', run.id).eq('user_id', context.userId);
    return { inserted: fresh.length, duplicates: duplicates.length, already: false };
  });
