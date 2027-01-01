-- Allow users to assign a custom name to each saved profile dataset.
alter table public.tiktok_profile_datasets
  add column if not exists dataset_name text;

alter table public.tiktok_profile_datasets
  add constraint tiktok_profile_datasets_dataset_name_length
  check (dataset_name is null or char_length(trim(dataset_name)) between 1 and 80);
