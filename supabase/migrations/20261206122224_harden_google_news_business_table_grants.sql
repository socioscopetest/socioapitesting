-- These tables contain private, user-owned Google News snapshots.
-- Remove direct anonymous access and avoid TRUNCATE/DDL-adjacent privileges
-- for authenticated users; RLS remains the row-level ownership boundary.

revoke all privileges on table
  public.google_news_business_snapshots,
  public.google_news_business_cards,
  public.google_news_business_articles
from anon;

revoke truncate, references, trigger on table
  public.google_news_business_snapshots,
  public.google_news_business_cards,
  public.google_news_business_articles
from authenticated;

grant select, insert, update, delete on table
  public.google_news_business_snapshots,
  public.google_news_business_cards,
  public.google_news_business_articles
to authenticated;
