-- =====================================================================
-- Gym-Tracker: Storage-Buckets & Zugriffsregeln
-- Beide Buckets sind PRIVAT. Dateien liegen unter <user_id>/<datei>.
-- Zugriff nur über kurzlebige, signierte URLs.
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('progress-photos', 'progress-photos', false, 10485760, array['image/jpeg','image/png','image/webp','image/heic','image/heif']),
  ('exercise-images', 'exercise-images', false, 5242880,  array['image/jpeg','image/png','image/webp','image/gif','image/svg+xml'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Der erste Ordner im Pfad muss die eigene Nutzer-ID sein.
create policy "eigene dateien lesen" on storage.objects for select to authenticated
  using (bucket_id in ('progress-photos','exercise-images')
         and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "eigene dateien hochladen" on storage.objects for insert to authenticated
  with check (bucket_id in ('progress-photos','exercise-images')
              and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "eigene dateien ändern" on storage.objects for update to authenticated
  using (bucket_id in ('progress-photos','exercise-images')
         and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id in ('progress-photos','exercise-images')
              and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "eigene dateien löschen" on storage.objects for delete to authenticated
  using (bucket_id in ('progress-photos','exercise-images')
         and (storage.foldername(name))[1] = (select auth.uid())::text);
