-- Private file bucket. Files live at  <client_id>/<random>-<filename>.
-- Reading a file requires being able to see its row in public.assets (so it inherits the table's rules).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('assets', 'assets', false, 52428800,
        array['image/png','image/jpeg','image/webp','image/gif','application/pdf','application/zip',
              'video/mp4','video/quicktime','text/plain','text/csv'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
                               allowed_mime_types = excluded.allowed_mime_types;

create policy "assets read" on storage.objects for select to authenticated
  using (bucket_id = 'assets'
         and exists (select 1 from public.assets a where a.path = storage.objects.name));   -- RLS on assets applies

create policy "assets upload" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'assets' and (
      app_private.is_admin()
      or (app_private.auth_role() = 'client' and (storage.foldername(name))[1] = app_private.auth_client_id()::text)
      or (app_private.auth_role() = 'freelancer' and exists (
            select 1 from public.requests r
             where r.assignee_id = auth.uid() and r.client_id::text = (storage.foldername(name))[1]))
    )
  );

create policy "assets delete" on storage.objects for delete to authenticated
  using (bucket_id = 'assets' and app_private.is_admin());
