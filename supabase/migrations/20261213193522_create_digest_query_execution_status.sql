create table if not exists public.digest_query_execution_status (
  user_id uuid not null references auth.users(id) on delete cascade,
  query_id text not null,
  category text not null,
  subtopic text not null,
  status text not null default 'pending' check (status in ('pending','processing','completed','failed')),
  latest_validation_id uuid null references public.digest_query_validations(id) on delete set null,
  last_error text null,
  started_at timestamptz null,
  finished_at timestamptz null,
  updated_at timestamptz not null default now(),
  primary key (user_id, query_id)
);
create index if not exists digest_query_execution_status_category_idx
  on public.digest_query_execution_status(user_id, category, status);
alter table public.digest_query_execution_status enable row level security;
drop policy if exists "Users manage own digest query execution status" on public.digest_query_execution_status;
create policy "Users manage own digest query execution status"
  on public.digest_query_execution_status for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.digest_query_execution_status to authenticated;
