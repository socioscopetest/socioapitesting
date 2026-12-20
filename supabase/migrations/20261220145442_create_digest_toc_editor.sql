-- Step 3 TOC editor: preserve AI suggestions separately from user-owned editorial structure.
alter table public.digest_categories
  add column if not exists ai_key text,
  add column if not exists origin text not null default 'manual'
    check (origin in ('ai','manual','system')),
  add column if not exists user_modified_at timestamptz;

alter table public.digest_topics
  add column if not exists ai_key text,
  add column if not exists origin text not null default 'manual'
    check (origin in ('ai','manual','system')),
  add column if not exists user_modified_at timestamptz;

create table if not exists public.digest_toc_runs (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'running' check (status in ('running','succeeded','failed')),
  provider text not null default 'google_gemini',
  model text,
  input_article_count integer not null default 0 check (input_article_count >= 0),
  input_snapshot jsonb not null default '{}'::jsonb check (jsonb_typeof(input_snapshot) = 'object'),
  suggestions jsonb not null default '{}'::jsonb check (jsonb_typeof(suggestions) = 'object'),
  error_message text,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  foreign key (edition_id,user_id) references public.digest_editions(id,user_id) on delete cascade,
  unique (id,edition_id,user_id)
);

create table if not exists public.digest_toc_exclusions (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  entity_type text not null check (entity_type in ('article','topic','category')),
  entity_key text not null,
  created_at timestamptz not null default now(),
  foreign key (edition_id,user_id) references public.digest_editions(id,user_id) on delete cascade,
  unique (edition_id,user_id,entity_type,entity_key)
);

create index if not exists digest_toc_runs_edition_created_idx
  on public.digest_toc_runs(edition_id,created_at desc);
create index if not exists digest_toc_exclusions_edition_idx
  on public.digest_toc_exclusions(edition_id,entity_type);

alter table public.digest_toc_runs enable row level security;
alter table public.digest_toc_exclusions enable row level security;

drop policy if exists digest_toc_runs_own on public.digest_toc_runs;
create policy digest_toc_runs_own on public.digest_toc_runs
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists digest_toc_exclusions_own on public.digest_toc_exclusions;
create policy digest_toc_exclusions_own on public.digest_toc_exclusions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all privileges on public.digest_toc_runs, public.digest_toc_exclusions from anon;
grant select, insert, update, delete on public.digest_toc_runs, public.digest_toc_exclusions to authenticated;
