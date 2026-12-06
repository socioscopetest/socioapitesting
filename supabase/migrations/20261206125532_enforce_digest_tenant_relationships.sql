alter table public.digest_editions add constraint digest_editions_id_user_unique unique (id,user_id);
alter table public.digest_topics add constraint digest_topics_id_user_unique unique (id,user_id);
alter table public.digest_articles add constraint digest_articles_id_user_unique unique (id,user_id);
alter table public.digest_categories add constraint digest_categories_id_user_unique unique (id,user_id);
alter table public.digest_categories add constraint digest_categories_edition_owner_fk foreign key (edition_id,user_id) references public.digest_editions(id,user_id) on delete cascade;
alter table public.digest_topics add constraint digest_topics_edition_owner_fk foreign key (edition_id,user_id) references public.digest_editions(id,user_id) on delete cascade;
alter table public.digest_topic_sources add constraint digest_topic_sources_topic_owner_fk foreign key (topic_id,user_id) references public.digest_topics(id,user_id) on delete cascade, add constraint digest_topic_sources_article_owner_fk foreign key (article_id,user_id) references public.digest_articles(id,user_id) on delete cascade;
alter table public.digest_generation_runs add constraint digest_generation_runs_edition_owner_fk foreign key (edition_id,user_id) references public.digest_editions(id,user_id) on delete cascade;
