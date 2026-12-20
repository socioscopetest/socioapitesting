-- Shared native Google News snapshots for Digest Step 2.
-- This migration is intentionally separate from the Business-only Apify QA tables.
create table if not exists public.digest_google_news_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  edition_id uuid not null references public.digest_editions(id) on delete cascade,
  feed_key text not null check (feed_key in ('indonesia','dunia','bisnis')),
  source_url text not null,
  fetched_at timestamptz not null default now(),
  status text not null default 'success' check (status in ('success','partial','failed')),
  total_cards integer not null default 0 check (total_cards >= 0),
  total_articles integer not null default 0 check (total_articles >= 0),
  extraction_metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (id,user_id,edition_id)
);

create table if not exists public.digest_google_news_cards (
  id uuid primary key default gen_random_uuid(),
  snapshot_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  edition_id uuid not null references public.digest_editions(id) on delete cascade,
  card_order integer not null check (card_order > 0),
  native_label text,
  more_coverage_url text,
  lead_original_title text,
  created_at timestamptz not null default now(),
  foreign key (snapshot_id,user_id,edition_id)
    references public.digest_google_news_snapshots(id,user_id,edition_id) on delete cascade,
  unique(snapshot_id,card_order),
  unique(id,user_id,edition_id)
);

create table if not exists public.digest_google_news_articles (
  id uuid primary key default gen_random_uuid(),
  snapshot_id uuid not null,
  card_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  edition_id uuid not null references public.digest_editions(id) on delete cascade,
  position integer not null check (position > 0),
  article_role text not null check (article_role in ('lead','related')),
  title text not null,
  google_news_url text not null,
  resolved_url text,
  publisher text,
  published_at timestamptz,
  image_url text,
  imported_article_id uuid references public.digest_articles(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (snapshot_id,user_id,edition_id)
    references public.digest_google_news_snapshots(id,user_id,edition_id) on delete cascade,
  foreign key (card_id,user_id,edition_id)
    references public.digest_google_news_cards(id,user_id,edition_id) on delete cascade,
  unique(card_id,position),
  unique(id,user_id,edition_id)
);

create index if not exists digest_google_news_snapshots_owner_feed_idx
  on public.digest_google_news_snapshots(user_id,edition_id,feed_key,fetched_at desc);
create index if not exists digest_google_news_cards_snapshot_order_idx
  on public.digest_google_news_cards(snapshot_id,card_order);
create index if not exists digest_google_news_articles_card_order_idx
  on public.digest_google_news_articles(card_id,position);

alter table public.digest_google_news_snapshots enable row level security;
alter table public.digest_google_news_cards enable row level security;
alter table public.digest_google_news_articles enable row level security;

drop policy if exists "Users manage own digest Google News snapshots" on public.digest_google_news_snapshots;
create policy "Users manage own digest Google News snapshots"
  on public.digest_google_news_snapshots for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "Users manage own digest Google News cards" on public.digest_google_news_cards;
create policy "Users manage own digest Google News cards"
  on public.digest_google_news_cards for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "Users manage own digest Google News articles" on public.digest_google_news_articles;
create policy "Users manage own digest Google News articles"
  on public.digest_google_news_articles for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select,insert,update,delete on public.digest_google_news_snapshots to authenticated;
grant select,insert,update,delete on public.digest_google_news_cards to authenticated;
grant select,insert,update,delete on public.digest_google_news_articles to authenticated;
