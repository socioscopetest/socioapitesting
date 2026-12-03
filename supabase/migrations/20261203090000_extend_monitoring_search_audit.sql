-- Extend saved monitoring history with sync metadata and safe owner-only deletion.
alter table public.monitoring_searches
  add column if not exists sync_status text not null default 'success'
    check (sync_status in ('success','failed')),
  add column if not exists error_message text,
  add column if not exists synced_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

update public.monitoring_searches
set sync_status = case when http_status between 200 and 299 then 'success' else 'failed' end,
    synced_at = coalesce(synced_at, created_at),
    updated_at = coalesce(updated_at, created_at),
    error_message = case when http_status between 200 and 299 then null else 'HTTP ' || http_status::text end
where synced_at is null;

create index if not exists monitoring_searches_user_platform_action_created_idx
  on public.monitoring_searches (user_id, platform, action, created_at desc);
create index if not exists monitoring_searches_user_status_created_idx
  on public.monitoring_searches (user_id, sync_status, created_at desc);

drop policy if exists "Users can delete their own monitoring searches" on public.monitoring_searches;
create policy "Users can delete their own monitoring searches"
  on public.monitoring_searches for delete to authenticated
  using ((select auth.uid()) = user_id);

grant delete on table public.monitoring_searches to authenticated;
