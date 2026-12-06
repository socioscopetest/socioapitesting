insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('digest-source-files','digest-source-files',false,20971520,array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','text/plain'])
on conflict (id) do update set public=false,file_size_limit=20971520,allowed_mime_types=excluded.allowed_mime_types;
create policy digest_source_files_read_own on storage.objects for select to authenticated using(bucket_id='digest-source-files' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy digest_source_files_insert_own on storage.objects for insert to authenticated with check(bucket_id='digest-source-files' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy digest_source_files_update_own on storage.objects for update to authenticated using(bucket_id='digest-source-files' and (storage.foldername(name))[1]=(select auth.uid())::text) with check(bucket_id='digest-source-files' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy digest_source_files_delete_own on storage.objects for delete to authenticated using(bucket_id='digest-source-files' and (storage.foldername(name))[1]=(select auth.uid())::text);
