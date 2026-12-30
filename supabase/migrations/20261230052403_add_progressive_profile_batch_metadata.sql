-- Progressive batch planning metadata. Provider continuation is not yet verified.
-- This stores the user's target and plan without fabricating follow-up requests.
alter table public.tiktok_profile_datasets
  add column if not exists target_total_count integer not null default 300,
  add column if not exists batch_size integer not null default 300,
  add column if not exists collection_mode text not null default 'manual',
  add column if not exists continuation_status text not null default 'unverified',
  add column if not exists available_count integer;

alter table public.tiktok_profile_datasets
  drop constraint if exists tiktok_profile_datasets_target_total_count_check,
  drop constraint if exists tiktok_profile_datasets_batch_size_check,
  drop constraint if exists tiktok_profile_datasets_collection_mode_check,
  drop constraint if exists tiktok_profile_datasets_continuation_status_check,
  drop constraint if exists tiktok_profile_datasets_available_count_check;

alter table public.tiktok_profile_datasets
  add constraint tiktok_profile_datasets_target_total_count_check check (target_total_count between 1 and 1000000),
  add constraint tiktok_profile_datasets_batch_size_check check (batch_size between 1 and 300),
  add constraint tiktok_profile_datasets_collection_mode_check check (collection_mode in ('automatic','manual')),
  add constraint tiktok_profile_datasets_continuation_status_check check (continuation_status in ('unverified','supported','unsupported')),
  add constraint tiktok_profile_datasets_available_count_check check (available_count is null or available_count >= 0);

comment on column public.tiktok_profile_datasets.target_total_count is 'Desired total post count across all batches in one dataset.';
comment on column public.tiktok_profile_datasets.batch_size is 'Maximum number of posts requested per provider batch (1-300).';
comment on column public.tiktok_profile_datasets.collection_mode is 'Automatic or manual continuation after provider support is verified.';
comment on column public.tiktok_profile_datasets.continuation_status is 'Provider continuation capability: unverified until a supported cursor/offset contract is confirmed.';
comment on column public.tiktok_profile_datasets.available_count is 'Total source population when explicitly supplied by provider; null means unknown.';
