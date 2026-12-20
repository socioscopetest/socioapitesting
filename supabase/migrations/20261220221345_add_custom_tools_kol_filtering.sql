-- Per-user, per-platform KOL qualification settings and persisted candidate profiles.
create table if not exists public.custom_tool_kol_filters (
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null check (platform in ('instagram','tiktok','twitter','threads','youtube')),
  min_followers bigint not null default 10000 check (min_followers >= 0),
  min_avg_likes bigint not null default 100 check (min_avg_likes >= 0),
  min_avg_comments bigint not null default 10 check (min_avg_comments >= 0),
  min_views bigint not null default 1000 check (min_views >= 0),
  min_engagement_rate numeric(8,3) not null default 2 check (min_engagement_rate >= 0 and min_engagement_rate <= 100),
  min_posts bigint not null default 20 check (min_posts >= 0),
  active_within_days integer not null default 30 check (active_within_days between 0 and 3650),
  require_original_content boolean not null default false,
  excluded_account_types jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, platform)
);
create table if not exists public.custom_tool_kol_candidates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null check (platform in ('instagram','tiktok','twitter','threads','youtube')),
  account_key text not null,
  username text,
  display_name text,
  profile_url text,
  avatar_url text,
  followers bigint,
  following bigint,
  avg_likes numeric,
  avg_comments numeric,
  views bigint,
  engagement_rate numeric(10,4),
  post_count bigint,
  last_active_at timestamptz,
  account_type text,
  qualification_status text not null check (qualification_status in ('KANDIDAT_KOL','AKUN_BESAR','MICRO_NICHE_KOL','ENGAGEMENT_RENDAH','PERLU_VERIFIKASI','TIDAK_MEMENUHI')),
  passed boolean not null,
  reasons jsonb not null default '[]'::jsonb,
  missing_metrics jsonb not null default '[]'::jsonb,
  metrics_json jsonb not null default '{}'::jsonb,
  source_search_id uuid references public.monitoring_searches(id) on delete set null,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, platform, account_key)
);
create index if not exists custom_tool_kol_candidates_user_status_idx
 on public.custom_tool_kol_candidates(user_id, qualification_status, updated_at desc);
create index if not exists custom_tool_kol_candidates_user_followers_idx
 on public.custom_tool_kol_candidates(user_id, platform, followers desc nulls last);
alter table public.custom_tool_kol_filters enable row level security;
alter table public.custom_tool_kol_candidates enable row level security;
drop policy if exists "Users manage own KOL filters" on public.custom_tool_kol_filters;
create policy "Users manage own KOL filters" on public.custom_tool_kol_filters for all to authenticated
 using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "Users manage own KOL candidates" on public.custom_tool_kol_candidates;
create policy "Users manage own KOL candidates" on public.custom_tool_kol_candidates for all to authenticated
 using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant select,insert,update,delete on public.custom_tool_kol_filters to authenticated;
grant select,insert,update,delete on public.custom_tool_kol_candidates to authenticated;
