-- Allow TikTok asynchronous data-collection request jobs in unified monitoring history.
alter table public.monitoring_searches
  drop constraint if exists monitoring_searches_action_check;

alter table public.monitoring_searches
  add constraint monitoring_searches_action_check
  check (
    action in ('search_post','search_profile','request_post','request_reply','request_profile')
    and (
      action not in ('request_post','request_reply','request_profile')
      or platform = 'tiktok'
    )
  );

create index if not exists monitoring_searches_tiktok_request_jobs_idx
  on public.monitoring_searches (user_id, created_at desc)
  where platform = 'tiktok'
    and action in ('request_post','request_reply','request_profile');
