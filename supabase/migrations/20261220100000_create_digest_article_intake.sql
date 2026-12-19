create unique index if not exists digest_editions_id_user_id_uidx on public.digest_editions(id,user_id);
create unique index if not exists digest_articles_id_user_id_uidx on public.digest_articles(id,user_id);
create table if not exists public.digest_article_intake (
 id uuid primary key default gen_random_uuid(),
 edition_id uuid not null,
 user_id uuid not null references auth.users(id) on delete cascade,
 source_kind text not null check(source_kind in ('url','file')),
 source_url text, file_name text, mime_type text, file_size bigint, storage_path text,
 status text not null default 'processing' check(status in ('uploading','processing','success','failed','duplicate','needs_review')),
 progress integer not null default 0 check(progress between 0 and 100),
 article_id uuid,
 duplicate_article_id uuid,
 extracted_metadata jsonb not null default '{}'::jsonb check(jsonb_typeof(extracted_metadata)='object'),
 error_message text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 constraint digest_article_intake_edition_owner_fk foreign key(edition_id,user_id) references public.digest_editions(id,user_id) on delete cascade,
 constraint digest_article_intake_article_owner_fk foreign key(article_id,user_id) references public.digest_articles(id,user_id) on delete set null (article_id),
 constraint digest_article_intake_duplicate_owner_fk foreign key(duplicate_article_id,user_id) references public.digest_articles(id,user_id) on delete set null (duplicate_article_id)
);
create index if not exists digest_article_intake_edition_created_idx on public.digest_article_intake(edition_id,created_at desc);
create index if not exists digest_article_intake_user_status_idx on public.digest_article_intake(user_id,status);
alter table public.digest_article_intake enable row level security;
create policy digest_article_intake_own on public.digest_article_intake for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
revoke all privileges on public.digest_article_intake from anon;
grant select,insert,update,delete on public.digest_article_intake to authenticated;
update storage.buckets set file_size_limit=20971520,allowed_mime_types=array[
'application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','text/plain','image/jpeg','image/png','image/webp'
] where id='digest-source-files';
