-- Step 4: per-topic AI generation with immutable drafts and explicit apply/approval.
alter table public.digest_generation_runs
  add column if not exists topic_id uuid references public.digest_topics(id) on delete cascade;

create index if not exists digest_generation_runs_topic_idx
  on public.digest_generation_runs(topic_id, created_at desc);

create table if not exists public.digest_generation_versions (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null,
  topic_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  generation_run_id uuid not null references public.digest_generation_runs(id) on delete cascade,
  version_number integer not null check (version_number > 0),
  summary text not null,
  insight text not null,
  source_ids uuid[] not null default '{}',
  status text not null default 'draft'
    check (status in ('draft','applied','approved','superseded')),
  created_at timestamptz not null default now(),
  applied_at timestamptz,
  approved_at timestamptz,
  foreign key (edition_id,user_id) references public.digest_editions(id,user_id) on delete cascade,
  foreign key (topic_id,edition_id,user_id) references public.digest_topics(id,edition_id,user_id) on delete cascade,
  unique (topic_id,version_number)
);

create index if not exists digest_generation_versions_topic_idx
  on public.digest_generation_versions(topic_id, version_number desc);

alter table public.digest_generation_versions enable row level security;
drop policy if exists digest_generation_versions_own on public.digest_generation_versions;
create policy digest_generation_versions_own on public.digest_generation_versions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all privileges on public.digest_generation_versions from anon;
grant select, insert, update on public.digest_generation_versions to authenticated;
