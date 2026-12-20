-- Keep the authenticated insert policy aligned with the already-applied production migration.
drop policy if exists "Users insert own digest Google News fetch attempts" on public.digest_google_news_fetch_attempts;
create policy "Users insert own digest Google News fetch attempts"
  on public.digest_google_news_fetch_attempts for insert to authenticated
  with check (user_id = auth.uid());
