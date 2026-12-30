-- TikTok Profile Content Analyzer: isolated, per-user datasets and post-level CRUD.
create table if not exists public.tiktok_profile_datasets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  profile_url text not null,
  profile_username text not null,
  display_name text,
  avatar_url text,
  requested_count integer not null default 300 check (requested_count between 1 and 300),
  period_start date,
  period_end date,
  status text not null default 'draft' check (status in ('draft','queued','processing','completed','partial','failed')),
  socioapi_job_id text,
  fetched_count integer not null default 0 check (fetched_count >= 0),
  matched_count integer not null default 0 check (matched_count >= 0),
  coverage_warning text,
  source_metadata jsonb not null default '{}'::jsonb,
  last_fetched_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_start is null or period_end is null or period_start <= period_end)
);
create index if not exists tiktok_profile_datasets_user_created_idx on public.tiktok_profile_datasets(user_id, created_at desc);
create index if not exists tiktok_profile_datasets_user_username_idx on public.tiktok_profile_datasets(user_id, profile_username);

create table if not exists public.tiktok_profile_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  dataset_id uuid not null references public.tiktok_profile_datasets(id) on delete cascade,
  platform_post_id text not null,
  owner_username text not null,
  post_url text,
  cover_url text,
  caption text not null default '',
  hashtags text[] not null default '{}',
  published_at timestamptz,
  views bigint,
  likes bigint,
  comments bigint,
  shares bigint,
  saves bigint,
  engagement_rate numeric(12,4),
  raw_payload jsonb not null default '{}'::jsonb,
  user_notes text,
  manual_category text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(dataset_id, platform_post_id),
  check (views is null or views >= 0),
  check (likes is null or likes >= 0),
  check (comments is null or comments >= 0),
  check (shares is null or shares >= 0),
  check (saves is null or saves >= 0)
);
create index if not exists tiktok_profile_posts_user_dataset_date_idx on public.tiktok_profile_posts(user_id, dataset_id, published_at desc);
create index if not exists tiktok_profile_posts_dataset_metrics_idx on public.tiktok_profile_posts(dataset_id, views desc nulls last);

create table if not exists public.tiktok_profile_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  dataset_id uuid not null references public.tiktok_profile_datasets(id) on delete cascade,
  ai_provider text not null default 'openai' check (ai_provider = 'openai'),
  ai_model text not null,
  analysis_json jsonb not null,
  post_count integer not null check (post_count >= 0),
  period_start date,
  period_end date,
  created_at timestamptz not null default now()
);
create index if not exists tiktok_profile_analyses_user_dataset_idx on public.tiktok_profile_analyses(user_id, dataset_id, created_at desc);

alter table public.tiktok_profile_datasets enable row level security;
alter table public.tiktok_profile_posts enable row level security;
alter table public.tiktok_profile_analyses enable row level security;

drop policy if exists "Users manage own TikTok profile datasets" on public.tiktok_profile_datasets;
create policy "Users manage own TikTok profile datasets" on public.tiktok_profile_datasets for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users manage own TikTok profile posts" on public.tiktok_profile_posts;
create policy "Users manage own TikTok profile posts" on public.tiktok_profile_posts for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users manage own TikTok profile analyses" on public.tiktok_profile_analyses;
create policy "Users manage own TikTok profile analyses" on public.tiktok_profile_analyses for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create or replace function public.set_tiktok_profile_analyzer_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end;
$$;
drop trigger if exists tiktok_profile_datasets_updated_at on public.tiktok_profile_datasets;
create trigger tiktok_profile_datasets_updated_at before update on public.tiktok_profile_datasets for each row execute function public.set_tiktok_profile_analyzer_updated_at();
drop trigger if exists tiktok_profile_posts_updated_at on public.tiktok_profile_posts;
create trigger tiktok_profile_posts_updated_at before update on public.tiktok_profile_posts for each row execute function public.set_tiktok_profile_analyzer_updated_at();
