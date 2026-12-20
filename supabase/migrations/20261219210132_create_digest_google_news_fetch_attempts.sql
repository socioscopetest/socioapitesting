create table if not exists public.digest_google_news_fetch_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  edition_id uuid not null references public.digest_editions(id) on delete cascade,
  feed_key text not null check (feed_key in ('indonesia')),
  attempt_no integer not null check (attempt_no > 0),
  rendering_mode text not null check (rendering_mode in ('html','default')),
  geo text not null,
  task_id text,
  http_status integer,
  api_status text,
  api_status_code integer,
  target_status_code integer,
  response_type text,
  outcome text not null check (outcome in ('success','failed','invalid_content')),
  error_message text,
  attempted_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists digest_google_news_fetch_attempts_owner_edition_idx
  on public.digest_google_news_fetch_attempts(user_id, edition_id, attempted_at desc);
alter table public.digest_google_news_fetch_attempts enable row level security;
drop policy if exists "Users read own digest Google News fetch attempts" on public.digest_google_news_fetch_attempts;
create policy "Users read own digest Google News fetch attempts"
  on public.digest_google_news_fetch_attempts for select to authenticated
  using (user_id = auth.uid());
drop policy if exists "Users insert own digest Google News fetch attempts" on public.digest_google_news_fetch_attempts;
create policy "Users insert own digest Google News fetch attempts"
  on public.digest_google_news_fetch_attempts for insert to authenticated
  with check (user_id = auth.uid());
grant select, insert on public.digest_google_news_fetch_attempts to authenticated;
