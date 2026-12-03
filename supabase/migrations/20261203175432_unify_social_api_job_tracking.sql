alter table public.monitoring_searches
  add column if not exists job_id text,
  add column if not exists upstream_platform text,
  add column if not exists upstream_username text;

create index if not exists monitoring_searches_user_created_idx
  on public.monitoring_searches (user_id, created_at desc);

create index if not exists monitoring_searches_job_id_idx
  on public.monitoring_searches (job_id)
  where job_id is not null;

create index if not exists monitoring_searches_platform_action_idx
  on public.monitoring_searches (platform, action, created_at desc);

update public.monitoring_searches
set sync_status = case
      when http_status >= 400
        or coalesce((response_json->>'status_code')::integer, http_status) >= 400
        or response_json->>'status' = 'error'
      then 'failed'
      else 'success'
    end,
    synced_at = coalesce(synced_at, created_at),
    updated_at = coalesce(updated_at, created_at);
