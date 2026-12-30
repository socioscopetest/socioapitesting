-- Extend the existing isolated analyzer storage without moving or rewriting TikTok rows.
alter table public.tiktok_profile_datasets
  add column if not exists platform text not null default 'tiktok';
alter table public.tiktok_profile_datasets
  drop constraint if exists tiktok_profile_datasets_platform_check;
alter table public.tiktok_profile_datasets
  add constraint tiktok_profile_datasets_platform_check check (platform in ('tiktok','instagram'));
create index if not exists tiktok_profile_datasets_user_platform_created_idx
  on public.tiktok_profile_datasets(user_id, platform, created_at desc);

comment on column public.tiktok_profile_datasets.platform is
  'Social platform for this analyzer dataset. Existing records remain TikTok.';
