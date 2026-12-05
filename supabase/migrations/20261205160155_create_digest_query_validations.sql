create table if not exists public.digest_query_validations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  query_id text not null,
  category text not null,
  subtopic text not null,
  query_expression text not null,
  window_start timestamptz not null,
  window_end timestamptz not null,
  http_status integer,
  api_status text,
  result_count integer not null default 0,
  credits_reported numeric,
  billing_before numeric,
  billing_after numeric,
  billing_delta numeric,
  sample_articles jsonb not null default '[]'::jsonb,
  relevance_decision text not null default 'pending' check (relevance_decision in ('pending','relevant','needs_revision','irrelevant')),
  relevance_notes text,
  activation_status text not null default 'disabled' check (activation_status in ('disabled','approved')),
  created_at timestamptz not null default now(),
  constraint digest_query_validations_window_check check (window_end > window_start),
  constraint digest_query_validations_articles_array check (jsonb_typeof(sample_articles) = 'array')
);
create index if not exists digest_query_validations_user_created_idx on public.digest_query_validations (user_id, created_at desc);
create index if not exists digest_query_validations_query_idx on public.digest_query_validations (user_id, query_id, created_at desc);
alter table public.digest_query_validations enable row level security;
drop policy if exists "Users can read own digest query validations" on public.digest_query_validations;
create policy "Users can read own digest query validations" on public.digest_query_validations for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can insert own digest query validations" on public.digest_query_validations;
create policy "Users can insert own digest query validations" on public.digest_query_validations for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users can update own digest query validations" on public.digest_query_validations;
create policy "Users can update own digest query validations" on public.digest_query_validations for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant select, insert, update on public.digest_query_validations to authenticated;
