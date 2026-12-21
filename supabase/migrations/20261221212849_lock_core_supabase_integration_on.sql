do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'integration_registry_supabase_must_stay_on'
      and conrelid = 'public.integration_registry'::regclass
  ) then
    alter table public.integration_registry
      add constraint integration_registry_supabase_must_stay_on
      check (provider <> 'supabase' or mode = 'on');
  end if;
end $$;
