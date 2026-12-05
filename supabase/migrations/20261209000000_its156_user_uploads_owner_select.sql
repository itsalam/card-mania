-- Let users delete their own uploads (ITS-156).
--
-- Storage only deletes objects the caller can also SELECT. user-uploads/ had insert, update and
-- delete policies but no select policy (reads go through the public bucket URL), so remove()
-- returned an empty list and left the file behind: replaced or removed avatars, and every
-- collection photo deleted since ITS-26.
--
-- This only exposes the caller's own folder through the API; the bucket is public, so the
-- files themselves were already readable by URL.

drop policy if exists "user_uploads_owner_select" on storage.objects;
create policy "user_uploads_owner_select"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'images'
    and (storage.foldername(name))[1] = 'user-uploads'
    and (storage.foldername(name))[2] = auth.uid()::text
  );
