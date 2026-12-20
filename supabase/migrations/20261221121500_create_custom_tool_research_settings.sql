create table if not exists public.custom_tool_research_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  issue_categories jsonb not null default '["Pemerintahan","Politik","Ekonomi","APBN","Pajak","Makan Bergizi Gratis","Danantara","IKN","DPR","BUMN","Pendidikan","Kesehatan","Ketenagakerjaan","Korupsi","Penegakan hukum","Demokrasi","Lingkungan","Pertambangan","Bencana","Kebijakan publik","Ketimpangan sosial","Infrastruktur","Lainnya"]'::jsonb,
  excluded_account_types jsonb not null default '["Artis","Komika","Musisi","Aktor dan aktris","Akun hiburan","Akun jual beli","Akun spam","Akun pengunggah ulang tanpa komentar orisinal"]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.custom_tool_research_settings enable row level security;
drop policy if exists "Users can view their own research settings" on public.custom_tool_research_settings;
create policy "Users can view their own research settings" on public.custom_tool_research_settings for select to authenticated using ((select auth.uid())=user_id);
drop policy if exists "Users can insert their own research settings" on public.custom_tool_research_settings;
create policy "Users can insert their own research settings" on public.custom_tool_research_settings for insert to authenticated with check ((select auth.uid())=user_id);
drop policy if exists "Users can update their own research settings" on public.custom_tool_research_settings;
create policy "Users can update their own research settings" on public.custom_tool_research_settings for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
grant select,insert,update on public.custom_tool_research_settings to authenticated;
