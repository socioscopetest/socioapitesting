-- Evidence-backed classifications for Custom Tools public social research.
-- Isolated from all Digest tables and policies.
create table if not exists public.custom_tool_content_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source_search_id uuid not null references public.monitoring_searches(id) on delete cascade,
  platform text not null check (platform in ('instagram','tiktok','twitter','threads','youtube')),
  original_id text,
  source_url text,
  published_at timestamptz,
  original_text text not null,
  category text not null check (category in ('PROVOKE','INFLUENCER','CAMPURAN','TIDAK RELEVAN','PERLU VERIFIKASI')),
  format text not null check (format in ('Political Satire','Political Commentary','Economic Commentary','Independent Media','Data & Research','Social Criticism','Public Policy Analysis','Investigative Journalism','Digital Activism','Lainnya')),
  topic text not null default '',
  summary text not null default '',
  reason text not null default '',
  supporting_excerpt text not null default 'Data belum tersedia',
  confidence text not null check (confidence in ('Tinggi','Sedang','Rendah')),
  verification_status text not null default 'Belum diverifikasi' check (verification_status in ('Belum diverifikasi','Perlu pemeriksaan','Terverifikasi')),
  limitation_note text not null default '',
  manual_category text check (manual_category is null or manual_category in ('PROVOKE','INFLUENCER','CAMPURAN','TIDAK RELEVAN','PERLU VERIFIKASI')),
  manual_format text check (manual_format is null or manual_format in ('Political Satire','Political Commentary','Economic Commentary','Independent Media','Data & Research','Social Criticism','Public Policy Analysis','Investigative Journalism','Digital Activism','Lainnya')),
  ai_model text not null default 'unknown',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint custom_tool_analysis_source_owner_fk foreign key (source_search_id,user_id)
    references public.monitoring_searches(id,user_id) on delete cascade
);

create index if not exists custom_tool_content_analyses_user_created_idx
  on public.custom_tool_content_analyses(user_id,created_at desc);
create index if not exists custom_tool_content_analyses_source_idx
  on public.custom_tool_content_analyses(source_search_id);

alter table public.custom_tool_content_analyses enable row level security;
drop policy if exists "Users can view their own public research analyses" on public.custom_tool_content_analyses;
create policy "Users can view their own public research analyses"
  on public.custom_tool_content_analyses for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "Users can create their own public research analyses" on public.custom_tool_content_analyses;
create policy "Users can create their own public research analyses"
  on public.custom_tool_content_analyses for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.monitoring_searches s
      where s.id = source_search_id and s.user_id = (select auth.uid())
    )
  );
drop policy if exists "Users can update their own public research analyses" on public.custom_tool_content_analyses;
create policy "Users can update their own public research analyses"
  on public.custom_tool_content_analyses for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists "Users can delete their own public research analyses" on public.custom_tool_content_analyses;
create policy "Users can delete their own public research analyses"
  on public.custom_tool_content_analyses for delete to authenticated
  using ((select auth.uid()) = user_id);
grant select,insert,update,delete on public.custom_tool_content_analyses to authenticated;
