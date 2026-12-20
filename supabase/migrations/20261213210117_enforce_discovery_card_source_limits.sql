alter table public.digest_discovery_runs
  add column if not exists candidate_count integer not null default 0 check (candidate_count >= 0),
  add column if not exists model text;

create or replace function public.enforce_digest_discovery_article_limit()
returns trigger
language plpgsql
as $$
declare
  existing_count integer;
begin
  select count(*) into existing_count
  from public.digest_discovery_articles
  where topic_id = new.topic_id
    and user_id = new.user_id
    and id <> new.id;
  if existing_count >= 4 then
    raise exception 'Satu kartu discovery maksimal memiliki empat sumber berita.';
  end if;
  return new;
end;
$$;

drop trigger if exists digest_discovery_article_limit on public.digest_discovery_articles;
create trigger digest_discovery_article_limit
before insert or update of topic_id, user_id on public.digest_discovery_articles
for each row execute function public.enforce_digest_discovery_article_limit();

create unique index if not exists digest_discovery_articles_unique_domain_per_topic
  on public.digest_discovery_articles(topic_id, lower(domain))
  where domain is not null and domain <> '';
