drop policy if exists "Authenticated users can read digest query registry" on public.digest_query_registry;
drop policy if exists "Authenticated users can manage digest query registry" on public.digest_query_registry;
create policy "Authenticated users can manage digest query registry"
  on public.digest_query_registry for all to authenticated
  using (true) with check (true);
