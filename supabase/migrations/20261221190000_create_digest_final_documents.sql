create table if not exists public.digest_final_documents (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null unique,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Daily Executive Digest',
  content_html text not null default '',
  toc_data jsonb not null default '{"items":[]}'::jsonb
    check (jsonb_typeof(toc_data) = 'object'),
  source_snapshot jsonb not null default '{"topics":[]}'::jsonb
    check (jsonb_typeof(source_snapshot) = 'object'),
  source_fingerprint text not null,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint digest_final_documents_edition_owner_fk
    foreign key (edition_id, user_id)
    references public.digest_editions(id, user_id)
    on delete cascade
);

create index if not exists digest_final_documents_user_updated_idx
  on public.digest_final_documents(user_id, updated_at desc);

alter table public.digest_final_documents enable row level security;

drop policy if exists digest_final_documents_own on public.digest_final_documents;
create policy digest_final_documents_own
  on public.digest_final_documents
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all privileges on public.digest_final_documents from anon;
grant select, insert, update, delete on public.digest_final_documents to authenticated;
