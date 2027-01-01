alter table public.tiktok_profile_datasets
  add column if not exists profile_avatar_url text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'tiktok_profile_datasets_profile_avatar_url_https'
      and conrelid = 'public.tiktok_profile_datasets'::regclass
  ) then
    alter table public.tiktok_profile_datasets
      add constraint tiktok_profile_datasets_profile_avatar_url_https
      check (profile_avatar_url is null or (profile_avatar_url ~ '^https://' and char_length(profile_avatar_url) <= 2000));
  end if;
end $$;
