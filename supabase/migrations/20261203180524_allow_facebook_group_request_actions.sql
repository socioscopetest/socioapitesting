alter table public.monitoring_searches drop constraint if exists monitoring_searches_action_check;

alter table public.monitoring_searches
  add constraint monitoring_searches_action_check
  check (
    (action in ('search_post', 'search_profile'))
    or (
      action in ('request_post', 'request_reply', 'request_profile')
      and platform in ('tiktok', 'instagram', 'facebook', 'youtube', 'threads', 'twitter')
    )
    or (
      action in ('request_search_groups', 'request_timeline_group', 'request_members_group')
      and platform = 'facebook'
    )
  );
