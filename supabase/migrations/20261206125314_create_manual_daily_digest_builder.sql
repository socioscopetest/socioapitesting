create table if not exists public.digest_source_domains (
  id uuid primary key default gen_random_uuid(),
  domain text not null unique,
  publisher_name text not null,
  credibility_tier text not null default 'unverified' check (credibility_tier in ('tier_1','tier_2','tier_3','unverified')),
  scope text not null default 'national' check (scope in ('national','international','regional','local')),
  is_active boolean not null default true,
  verification_note text,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.digest_source_domains (domain,publisher_name,credibility_tier,scope,verification_note,verified_at)
values
 ('detik.com','detikcom','tier_1','national','Contoh media nasional dari spesifikasi editorial; perlu review berkala.',now()),
 ('kompas.com','Kompas.com','tier_1','national','Contoh media nasional dari spesifikasi editorial; perlu review berkala.',now()),
 ('kompas.id','Kompas.id','tier_1','national','Contoh media nasional dari spesifikasi editorial; perlu review berkala.',now()),
 ('kontan.co.id','Kontan','tier_1','national','Contoh media nasional dari spesifikasi editorial; perlu review berkala.',now()),
 ('bisnis.com','Bisnis.com','tier_1','national','Contoh media nasional dari spesifikasi editorial; perlu review berkala.',now())
on conflict (domain) do update set publisher_name=excluded.publisher_name,credibility_tier=excluded.credibility_tier,scope=excluded.scope,is_active=true,updated_at=now();

create table if not exists public.digest_editions (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 title text not null default 'Daily Executive Digest', edition_date date not null default current_date,
 status text not null default 'draft' check(status in ('draft','confirmed','generating','ready','published','archived')),
 workflow_mode text not null default 'manual' check(workflow_mode in ('manual','automated','hybrid')),
 editorial_confirmed_at timestamptz, generated_at timestamptz, published_at timestamptz,
 metadata jsonb not null default '{}'::jsonb check(jsonb_typeof(metadata)='object'),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(id,user_id)
);
create table if not exists public.digest_categories (
 id uuid primary key default gen_random_uuid(), edition_id uuid not null references public.digest_editions(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade, name text not null,
 sort_order integer not null default 1 check(sort_order>=1), created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(), unique(id,edition_id,user_id), unique(id,user_id)
);
create table if not exists public.digest_topics (
 id uuid primary key default gen_random_uuid(), edition_id uuid not null references public.digest_editions(id) on delete cascade,
 category_id uuid not null references public.digest_categories(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade, title text not null,
 summary text not null default '', insight text not null default '', sort_order integer not null default 1 check(sort_order>=1),
 editorial_status text not null default 'draft' check(editorial_status in ('draft','confirmed','generated','edited')),
 generation_feedback text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(id,edition_id,user_id), unique(id,user_id),
 foreign key(category_id,edition_id,user_id) references public.digest_categories(id,edition_id,user_id) on delete cascade
);
create table if not exists public.digest_articles (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 source_type text not null default 'manual' check(source_type in ('manual','google_news','apify','socioapi','upload')),
 title text not null, article_url text, publisher text, domain text, published_at timestamptz, image_url text,
 body_text text not null default '', credibility_tier text not null default 'unverified' check(credibility_tier in ('tier_1','tier_2','tier_3','unverified')),
 domain_registry_id uuid references public.digest_source_domains(id) on delete set null,
 dedupe_key text not null, raw_payload jsonb not null default '{}'::jsonb check(jsonb_typeof(raw_payload)='object'),
 storage_path text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(user_id,dedupe_key), unique(id,user_id)
);
create table if not exists public.digest_topic_sources (
 id uuid primary key default gen_random_uuid(), topic_id uuid not null references public.digest_topics(id) on delete cascade,
 article_id uuid not null references public.digest_articles(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 source_role text not null default 'supporting' check(source_role in ('lead','supporting')),
 sort_order integer not null default 1 check(sort_order>=1), created_at timestamptz not null default now(),
 unique(topic_id,article_id)
);
create table if not exists public.digest_generation_runs (
 id uuid primary key default gen_random_uuid(), edition_id uuid not null references public.digest_editions(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 status text not null default 'queued' check(status in ('queued','running','succeeded','failed')),
 provider text, model text, feedback text, input_snapshot jsonb not null default '{}'::jsonb,
 output_snapshot jsonb not null default '{}'::jsonb, error_message text,
 started_at timestamptz, completed_at timestamptz, created_at timestamptz not null default now()
);
create index if not exists digest_editions_user_date_idx on public.digest_editions(user_id,edition_date desc);
create index if not exists digest_categories_edition_order_idx on public.digest_categories(edition_id,sort_order);
create index if not exists digest_topics_category_order_idx on public.digest_topics(category_id,sort_order);
create index if not exists digest_articles_user_created_idx on public.digest_articles(user_id,created_at desc);
create index if not exists digest_topic_sources_topic_idx on public.digest_topic_sources(topic_id,sort_order);
create index if not exists digest_generation_runs_edition_idx on public.digest_generation_runs(edition_id,created_at desc);
alter table public.digest_source_domains enable row level security;
alter table public.digest_editions enable row level security;
alter table public.digest_categories enable row level security;
alter table public.digest_topics enable row level security;
alter table public.digest_articles enable row level security;
alter table public.digest_topic_sources enable row level security;
alter table public.digest_generation_runs enable row level security;
create policy digest_source_domains_read_authenticated on public.digest_source_domains for select to authenticated using(is_active=true);
create policy digest_editions_own on public.digest_editions for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy digest_categories_own on public.digest_categories for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy digest_topics_own on public.digest_topics for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy digest_articles_own on public.digest_articles for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy digest_topic_sources_own on public.digest_topic_sources for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy digest_generation_runs_own on public.digest_generation_runs for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
revoke all privileges on public.digest_source_domains,public.digest_editions,public.digest_categories,public.digest_topics,public.digest_articles,public.digest_topic_sources,public.digest_generation_runs from anon;
grant select on public.digest_source_domains to authenticated;
grant select,insert,update,delete on public.digest_editions,public.digest_categories,public.digest_topics,public.digest_articles,public.digest_topic_sources,public.digest_generation_runs to authenticated;
