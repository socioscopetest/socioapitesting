-- Operational integration registry and request lifecycle telemetry.
create table if not exists public.integration_registry (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('socioapi','supabase','gemini','openai','decodo','apify')),
  mode text not null default 'on' check (mode in ('on','off','paused')),
  notes text,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (user_id, provider)
);

create table if not exists public.api_request_activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('socioapi','supabase','gemini','openai','decodo','apify')),
  operation text not null,
  status text not null default 'processing' check (status in ('queued','processing','completed','failed','timeout','rejected')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  duration_ms integer check (duration_ms is null or duration_ms >= 0),
  http_status integer check (http_status is null or http_status between 100 and 599),
  credits_used numeric check (credits_used is null or credits_used >= 0),
  input_tokens bigint check (input_tokens is null or input_tokens >= 0),
  output_tokens bigint check (output_tokens is null or output_tokens >= 0),
  result_count integer check (result_count is null or result_count >= 0),
  error_code text,
  error_message text,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object')
);

create index if not exists integration_registry_user_idx on public.integration_registry (user_id, provider);
create index if not exists api_request_activity_user_started_idx on public.api_request_activity (user_id, started_at desc);
create index if not exists api_request_activity_user_status_idx on public.api_request_activity (user_id, status, started_at desc);
create index if not exists api_request_activity_provider_started_idx on public.api_request_activity (user_id, provider, started_at desc);

alter table public.integration_registry enable row level security;
alter table public.api_request_activity enable row level security;

drop policy if exists "Users can read their integration registry" on public.integration_registry;
create policy "Users can read their integration registry" on public.integration_registry for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can create their integration registry" on public.integration_registry;
create policy "Users can create their integration registry" on public.integration_registry for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users can update their integration registry" on public.integration_registry;
create policy "Users can update their integration registry" on public.integration_registry for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "Users can read their request activity" on public.api_request_activity;
create policy "Users can read their request activity" on public.api_request_activity for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can create their request activity" on public.api_request_activity;
create policy "Users can create their request activity" on public.api_request_activity for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users can update their request activity" on public.api_request_activity;
create policy "Users can update their request activity" on public.api_request_activity for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on table public.integration_registry, public.api_request_activity from anon;
grant select, insert, update on table public.integration_registry to authenticated;
grant select, insert, update on table public.api_request_activity to authenticated;
