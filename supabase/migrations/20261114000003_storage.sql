-- Theeka Phase 2 · Migration 3/3 · Storage buckets and policies
-- Convention: every object path starts with the owner's user id:  <user_id>/<file>
--   avatars, portfolio     -> public URLs (profile pictures and portfolio are meant to be seen)
--   verification-docs      -> PRIVATE: owner and admins only, never a public URL

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('portfolio', 'portfolio', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('verification-docs', 'verification-docs', false, 10485760, array['image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Owners manage files inside their own folder (public buckets: URLs work without a select policy)
do $$
declare b text;
begin
  foreach b in array array['avatars', 'portfolio', 'verification-docs']
  loop
    execute format($f$create policy %I on storage.objects for insert to authenticated
      with check (bucket_id = %L and (storage.foldername(name))[1] = (select auth.uid())::text)$f$, b || '_insert_own', b);
    execute format($f$create policy %I on storage.objects for select to authenticated
      using (bucket_id = %L and (storage.foldername(name))[1] = (select auth.uid())::text)$f$, b || '_select_own', b);
    execute format($f$create policy %I on storage.objects for delete to authenticated
      using (bucket_id = %L and (storage.foldername(name))[1] = (select auth.uid())::text)$f$, b || '_delete_own', b);
  end loop;
  foreach b in array array['avatars', 'portfolio']
  loop
    execute format($f$create policy %I on storage.objects for update to authenticated
      using (bucket_id = %L and (storage.foldername(name))[1] = (select auth.uid())::text)
      with check (bucket_id = %L and (storage.foldername(name))[1] = (select auth.uid())::text)$f$, b || '_update_own', b, b);
  end loop;
end $$;

-- Admins may read verification documents to review them
create policy verification_docs_admin_select on storage.objects for select to authenticated
  using (bucket_id = 'verification-docs' and public.is_admin());
