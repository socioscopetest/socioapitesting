-- User theme and display preferences stored per authenticated profile.
alter table public.profiles
  add column if not exists preferences jsonb not null default '{}'::jsonb;

alter table public.profiles
  drop constraint if exists profiles_preferences_object_check;

alter table public.profiles
  add constraint profiles_preferences_object_check
  check (jsonb_typeof(preferences) = 'object');
