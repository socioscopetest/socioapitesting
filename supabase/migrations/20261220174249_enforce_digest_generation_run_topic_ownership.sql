-- A run may only target a topic belonging to the same edition and user.
alter table public.digest_generation_runs
  add constraint digest_generation_runs_topic_owner_fk
  foreign key (topic_id, edition_id, user_id)
  references public.digest_topics(id, edition_id, user_id)
  on delete cascade;
