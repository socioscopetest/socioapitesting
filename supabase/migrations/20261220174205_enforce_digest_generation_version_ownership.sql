-- Ensure a generated version can only reference a run from the same edition and user.
alter table public.digest_generation_runs
  add constraint digest_generation_runs_id_edition_user_key unique (id, edition_id, user_id);

alter table public.digest_generation_versions
  drop constraint if exists digest_generation_versions_generation_run_id_fkey;

alter table public.digest_generation_versions
  add constraint digest_generation_versions_run_owner_fk
  foreign key (generation_run_id, edition_id, user_id)
  references public.digest_generation_runs(id, edition_id, user_id)
  on delete cascade;
