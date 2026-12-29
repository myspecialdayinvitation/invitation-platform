-- =============================================================================
-- Storage: public-read `media` bucket, writes restricted to admins.
-- Files are served through public URLs (bucket is public). Listing, upload,
-- update and delete through the API require an admin session.
-- An object can only be deleted after its media_files row is gone, and that
-- row's deletion is itself blocked while active invitations use it.
-- =============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'media',
  'media',
  true,
  52428800, -- 50 MB (Supabase free tier per-file limit)
  array[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif',
    'video/mp4', 'video/webm', 'video/quicktime',
    'audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/wav'
  ]
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "media bucket: admin read" on storage.objects
  for select to authenticated
  using (bucket_id = 'media' and public.is_admin());

create policy "media bucket: admin insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'media' and public.is_admin());

create policy "media bucket: admin update" on storage.objects
  for update to authenticated
  using (bucket_id = 'media' and public.is_admin())
  with check (bucket_id = 'media' and public.is_admin());

create policy "media bucket: admin delete unreferenced" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'media'
    and public.is_admin()
    and not exists (
      select 1 from public.media_files mf
      where mf.storage_bucket = storage.objects.bucket_id
        and mf.storage_key = storage.objects.name
    )
  );
