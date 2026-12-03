-- Custom Tools execution history. Results remain in monitoring_searches;
-- this table records each run and the source IDs produced by that run.
create table if not exists public.custom_tool_runs (
  id uuid primary key default gen_random_uuid(),
  custom_tool_id uuid not null references public.custom_tools(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  platforms text[] not null default '{}',
  status text not null default 'running'
    check (status in ('running', 'succeeded', 'partial', 'failed')),
  request_config jsonb not null default '{}'::jsonb
    check (jsonb_typeof(request_config) = 'object'),
  source_search_ids uuid[] not null default '{}',
  total_results integer not null default 0 check (total_results >= 0),
  credits_used numeric(14,4) not null default 0 check (credits_used >= 0),
  result_summary jsonb not null default '{}'::jsonb
    check (jsonb_typeof(result_summary) = 'object'),
  error_message text,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists custom_tool_runs_user_created_idx
  on public.custom_tool_runs (user_id, created_at desc);
create index if not exists custom_tool_runs_tool_created_idx
  on public.custom_tool_runs (custom_tool_id, created_at desc);

alter table public.custom_tool_runs enable row level security;

drop policy if exists "Users can view their own custom tool runs" on public.custom_tool_runs;
create policy "Users can view their own custom tool runs"
  on public.custom_tool_runs for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own custom tool runs" on public.custom_tool_runs;
create policy "Users can create their own custom tool runs"
  on public.custom_tool_runs for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.custom_tools t
      where t.id = custom_tool_id and t.user_id = (select auth.uid())
    )
  );

drop policy if exists "Users can update their own custom tool runs" on public.custom_tool_runs;
create policy "Users can update their own custom tool runs"
  on public.custom_tool_runs for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own custom tool runs" on public.custom_tool_runs;
create policy "Users can delete their own custom tool runs"
  on public.custom_tool_runs for delete to authenticated
  using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.custom_tool_runs to authenticated;
