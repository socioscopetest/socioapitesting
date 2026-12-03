create table if not exists public.custom_tools (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 100),
  description text not null default '' check (char_length(description) <= 500),
  subject_type text not null check (subject_type in ('brand','topic','keyword')),
  subject text not null check (char_length(subject) between 1 and 200),
  platforms jsonb not null default '[]'::jsonb,
  source_search_ids uuid[] not null default '{}',
  analysis_config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.custom_tools enable row level security;

create policy "Users can view their own custom tools"
  on public.custom_tools for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own custom tools"
  on public.custom_tools for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own custom tools"
  on public.custom_tools for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own custom tools"
  on public.custom_tools for delete to authenticated
  using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.custom_tools to authenticated;
