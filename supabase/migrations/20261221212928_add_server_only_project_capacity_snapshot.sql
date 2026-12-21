create or replace function public.get_project_capacity()
returns jsonb
language sql
security definer
set search_path = pg_catalog, public, storage
as $$
  select jsonb_build_object(
    'database_bytes', pg_database_size(current_database()),
    'storage_bytes', coalesce((
      select sum((metadata->>'size')::bigint)
      from storage.objects
      where metadata->>'size' ~ '^[0-9]+$'
    ), 0),
    'storage_objects', (select count(*) from storage.objects)
  );
$$;

revoke all on function public.get_project_capacity() from public, anon, authenticated;
grant execute on function public.get_project_capacity() to service_role;
