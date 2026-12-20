-- Task 9.5: files in the public-media bucket stay viewable by their link
-- (public bucket URLs do not use these rules), but visitors can no longer
-- list every file name. Only the staff who may write a folder can list it
-- (needed to replace or delete their own files).
drop policy if exists "public-media read" on storage.objects;
create policy "public-media read" on storage.objects for select
  using (bucket_id = 'public-media' and private.can_write_public_media((storage.foldername(name))[1]));
