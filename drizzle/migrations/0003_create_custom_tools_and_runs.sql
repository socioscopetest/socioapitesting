create table if not exists public.custom_tools (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  name text not null,
  description text not null default '',
  subject_type text not null default 'brand' check (subject_type in ('brand','topic','keyword')),
  subject text not null,
  platforms text[] not null default '{}'::text[],
  source_search_ids uuid[] not null default '{}'::uuid[],
  analysis_config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.custom_tool_runs (
  id uuid primary key default gen_random_uuid(),
  custom_tool_id uuid not null references public.custom_tools(id) on delete cascade,
  user_id uuid not null,
  status text not null default 'running' check (status in ('running','succeeded','partial','failed')),
  platforms text[] not null default '{}'::text[],
  request_config jsonb not null default '{}'::jsonb,
  source_search_ids uuid[] not null default '{}'::uuid[],
  total_results integer not null default 0 check (total_results >= 0),
  credits_used numeric not null default 0,
  result_summary jsonb not null default '{}'::jsonb,
  error_message text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

grant select, insert, update, delete on table public.custom_tools to authenticated;
grant all on table public.custom_tools to service_role;
grant select, insert, update, delete on table public.custom_tool_runs to authenticated;
grant all on table public.custom_tool_runs to service_role;

alter table public.custom_tools enable row level security;
alter table public.custom_tool_runs enable row level security;

create policy "Users can read their own custom tools" on public.custom_tools for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can create their own custom tools" on public.custom_tools for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can update their own custom tools" on public.custom_tools for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users can delete their own custom tools" on public.custom_tools for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Users can read their own custom tool runs" on public.custom_tool_runs for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can create their own custom tool runs" on public.custom_tool_runs for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can update their own custom tool runs" on public.custom_tool_runs for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users can delete their own custom tool runs" on public.custom_tool_runs for delete to authenticated using ((select auth.uid()) = user_id);

create index if not exists custom_tools_user_updated_idx on public.custom_tools (user_id, updated_at desc);
create index if not exists custom_tool_runs_user_created_idx on public.custom_tool_runs (user_id, created_at desc);
create index if not exists custom_tool_runs_tool_created_idx on public.custom_tool_runs (custom_tool_id, created_at desc);