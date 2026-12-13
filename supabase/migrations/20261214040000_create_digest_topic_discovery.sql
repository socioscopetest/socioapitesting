create table if not exists public.digest_discovery_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'running' check (status in ('running','completed','failed')),
  query_ids text[] not null default '{}',
  window_start timestamptz not null,
  window_end timestamptz not null,
  article_count integer not null default 0 check (article_count >= 0),
  topic_count integer not null default 0 check (topic_count >= 0),
  credits_used numeric(12,4),
  error_message text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists digest_discovery_runs_user_created_idx on public.digest_discovery_runs(user_id, created_at desc);
create table if not exists public.digest_discovery_topics (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.digest_discovery_runs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 500),
  summary text not null default '',
  category text not null default '',
  relevance_reason text not null default '',
  relevance_score integer not null default 0 check (relevance_score between 0 and 100),
  sort_order integer not null default 1 check (sort_order >= 1),
  created_at timestamptz not null default now(),
  unique (id, run_id, user_id)
);
create index if not exists digest_discovery_topics_run_idx on public.digest_discovery_topics(run_id, sort_order);
create table if not exists public.digest_discovery_articles (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.digest_discovery_runs(id) on delete cascade,
  topic_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  article_url text,
  publisher text,
  domain text,
  published_at timestamptz,
  snippet text not null default '',
  relevance_reason text not null default '',
  relevance_score integer not null default 0 check (relevance_score between 0 and 100),
  source_query_id text,
  source_query_expression text,
  digest_article_id uuid references public.digest_articles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint digest_discovery_articles_topic_fk foreign key (topic_id, run_id, user_id) references public.digest_discovery_topics(id, run_id, user_id) on delete cascade
);
create index if not exists digest_discovery_articles_topic_idx on public.digest_discovery_articles(topic_id, relevance_score desc);
create index if not exists digest_discovery_articles_run_idx on public.digest_discovery_articles(run_id);
alter table public.digest_discovery_runs enable row level security;
alter table public.digest_discovery_topics enable row level security;
alter table public.digest_discovery_articles enable row level security;
create policy "digest_discovery_runs_owner_all" on public.digest_discovery_runs for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "digest_discovery_topics_owner_all" on public.digest_discovery_topics for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "digest_discovery_articles_owner_all" on public.digest_discovery_articles for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.digest_discovery_runs to authenticated;
grant select, insert, update, delete on public.digest_discovery_topics to authenticated;
grant select, insert, update, delete on public.digest_discovery_articles to authenticated;
