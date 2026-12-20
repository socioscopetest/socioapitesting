import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { Json } from '@/integrations/supabase/types';
import type { KolDatabase } from './research-database';
import { evaluateKolAccount, type KolFilter, type KolPlatform } from './kol-evaluation';

const platforms = ['instagram','tiktok','twitter','threads','youtube'] as const;
const filterSchema = z.object({
 min_followers:z.number().int().min(0).max(10000000000),
 min_avg_likes:z.number().int().min(0).max(10000000000),
 min_avg_comments:z.number().int().min(0).max(10000000000),
 min_views:z.number().int().min(0).max(100000000000),
 min_engagement_rate:z.number().min(0).max(100),
 min_posts:z.number().int().min(0).max(100000000),
 active_within_days:z.number().int().min(0).max(3650),
 require_original_content:z.boolean(),
 excluded_account_types:z.array(z.string().max(100)).max(50),
});
const defaults=(platform:KolPlatform):KolFilter=>({min_followers:10000,min_avg_likes:100,min_avg_comments:10,min_views:1000,min_engagement_rate:2,min_posts:20,active_within_days:30,require_original_content:false,excluded_account_types:[]});
const dbOf=(client:unknown)=>client as import('@supabase/supabase-js').SupabaseClient<KolDatabase>;

export const saveKolFilter = createServerFn({method:'POST'})
 .middleware([requireSupabaseAuth])
 .inputValidator((input:unknown)=>z.object({platform:z.enum(platforms),filter:filterSchema}).parse(input))
 .handler(async({data,context})=>{
  const db=dbOf(context.supabase);
  const {error}=await db.from('custom_tool_kol_filters').upsert({user_id:context.userId,platform:data.platform,...data.filter,updated_at:new Date().toISOString()},{onConflict:'user_id,platform'});
  if(error)throw new Error('Pengaturan filter KOL gagal disimpan: '+error.message);
  return {ok:true,platform:data.platform};
 });

export const loadKolFilters = createServerFn({method:'GET'})
 .middleware([requireSupabaseAuth])
 .handler(async({context})=>{
  const {data,error}=await dbOf(context.supabase).from('custom_tool_kol_filters').select('*').eq('user_id',context.userId);
  if(error)throw new Error('Pengaturan filter KOL gagal dimuat: '+error.message);
  return {filters:data??[]};
 });

export const evaluateAndSaveKolCandidates = createServerFn({method:'POST'})
 .middleware([requireSupabaseAuth])
 .inputValidator((input:unknown)=>z.object({
  platform:z.enum(platforms),
  sourceSearchId:z.string().uuid().nullable().optional(),
  candidates:z.array(z.record(z.string(),z.unknown())).max(1000),
 }).parse(input))
 .handler(async({data,context})=>{
  const db=dbOf(context.supabase);
  const platform=data.platform as KolPlatform;
  const {data:storedFilter,error:filterError}=await db.from('custom_tool_kol_filters').select('*').eq('user_id',context.userId).eq('platform',platform).maybeSingle();
  if(filterError)throw new Error('Filter KOL gagal dibaca: '+filterError.message);
  const filter:KolFilter=storedFilter?{
   min_followers:storedFilter.min_followers,min_avg_likes:storedFilter.min_avg_likes,min_avg_comments:storedFilter.min_avg_comments,min_views:storedFilter.min_views,min_engagement_rate:Number(storedFilter.min_engagement_rate),min_posts:storedFilter.min_posts,active_within_days:storedFilter.active_within_days,require_original_content:storedFilter.require_original_content,excluded_account_types:Array.isArray(storedFilter.excluded_account_types)?storedFilter.excluded_account_types.filter((v):v is string=>typeof v==='string'):[]
  }:defaults(platform);
  if(data.sourceSearchId){
   const {data:source,error}=await db.from('monitoring_searches').select('id').eq('id',data.sourceSearchId).eq('user_id',context.userId).maybeSingle();
   if(error||!source)throw new Error('Sumber pencarian tidak ditemukan atau bukan milik pengguna ini.');
  }
  const evaluations=data.candidates.map(item=>evaluateKolAccount(platform,item,filter));
  const rows=evaluations.filter(x=>x.account_key).map(x=>({
   user_id:context.userId,platform,account_key:x.account_key,username:x.username,display_name:x.display_name,profile_url:x.profile_url,avatar_url:x.avatar_url,
   followers:x.metrics.followers,following:x.metrics.following,avg_likes:x.metrics.avg_likes,avg_comments:x.metrics.avg_comments,views:x.metrics.views,
   engagement_rate:x.metrics.engagement_rate,post_count:x.metrics.post_count,last_active_at:x.last_active_at,account_type:x.account_type,
   qualification_status:x.status,passed:x.passed,reasons:x.reasons as unknown as Json,missing_metrics:x.missing_metrics as unknown as Json,
   metrics_json:x.metrics as unknown as Json,source_search_id:data.sourceSearchId??null,last_seen_at:new Date().toISOString(),updated_at:new Date().toISOString()
  }));
  if(rows.length){
   const {error}=await db.from('custom_tool_kol_candidates').upsert(rows,{onConflict:'user_id,platform,account_key'});
   if(error)throw new Error('Sinkronisasi kandidat KOL gagal: '+error.message);
  }
  return {ok:true,evaluated_count:evaluations.length,saved_count:rows.length,passed_count:evaluations.filter(x=>x.passed).length,results:evaluations};
 });

export const loadKolCandidates = createServerFn({method:'GET'})
 .middleware([requireSupabaseAuth])
 .handler(async({context})=>{
  const {data,error}=await dbOf(context.supabase).from('custom_tool_kol_candidates').select('*').eq('user_id',context.userId).order('updated_at',{ascending:false}).limit(500);
  if(error)throw new Error('Database kandidat KOL gagal dimuat: '+error.message);
  return {candidates:data??[]};
 });
