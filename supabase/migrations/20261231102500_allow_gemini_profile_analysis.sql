-- Allow both historical OpenAI and current Gemini analysis records.
alter table public.tiktok_profile_analyses
  drop constraint if exists tiktok_profile_analyses_ai_provider_check;

alter table public.tiktok_profile_analyses
  add constraint tiktok_profile_analyses_ai_provider_check
  check (ai_provider in ('openai', 'gemini'));
