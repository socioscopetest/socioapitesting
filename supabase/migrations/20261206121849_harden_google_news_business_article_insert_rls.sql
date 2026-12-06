-- Keep Google News Business article inserts scoped to the exact parent card tuple.
-- The previous policy compared c.snapshot_id to itself, which did not verify
-- that the inserted article's snapshot_id matched its parent card.

drop policy if exists gnb_articles_insert_own on public.google_news_business_articles;

create policy gnb_articles_insert_own
on public.google_news_business_articles
for insert
to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.google_news_business_cards c
    where c.id = google_news_business_articles.card_id
      and c.snapshot_id = google_news_business_articles.snapshot_id
      and c.user_id = google_news_business_articles.user_id
      and c.user_id = (select auth.uid())
  )
);
