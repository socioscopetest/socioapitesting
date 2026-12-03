-- Ensure a run cannot be reassigned to another user's Custom Tool.
drop policy if exists "Users can update their own custom tool runs" on public.custom_tool_runs;
create policy "Users can update their own custom tool runs"
  on public.custom_tool_runs for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.custom_tools t
      where t.id = custom_tool_id and t.user_id = (select auth.uid())
    )
  );
