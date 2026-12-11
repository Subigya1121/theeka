-- Persist pending verification-document references separately from submitted history.
create table public.verification_document_drafts (
  object_path text primary key,
  professional_id uuid not null references public.professional_profiles (id) on delete cascade,
  file_name text not null check (char_length(file_name) between 1 and 255),
  state text not null default 'ready' check (state in ('ready', 'deleting')),
  created_at timestamptz not null default now()
);

alter table public.verification_document_drafts enable row level security;
revoke all on public.verification_document_drafts from anon, authenticated;
grant select on public.verification_document_drafts to authenticated;
create policy verification_document_drafts_select_own on public.verification_document_drafts
  for select to authenticated using (public.owns_professional(professional_id));
create index verification_document_drafts_professional_idx
  on public.verification_document_drafts (professional_id, created_at);

-- Historical rows are immutable evidence. Older unsubmitted objects are eligible only
-- for an explicit owner-initiated Storage delete. The fixed cutoff is conservative;
-- cutoff-day/newer unregistered objects remain for administrator cleanup after reference checks.
drop policy if exists "verification-docs_delete_own" on storage.objects;
create policy verification_docs_delete_draft on storage.objects for delete to authenticated
  using (
    bucket_id = 'verification-docs'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not exists (
      select 1 from public.verification_submissions s
       where name = any(s.document_paths)
    )
    and (
      exists (
        select 1 from public.verification_document_drafts d
         where d.object_path = name and d.state = 'deleting'
           and public.owns_professional(d.professional_id)
      )
      or (
        created_at < timestamptz '2026-12-10 00:00:00+00'
        and not exists (
          select 1 from public.verification_document_drafts d where d.object_path = name
        )
      )
    )
  );

create function public.save_verification_document_draft(p_path text, p_file_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  p public.professional_profiles;
  existing_professional uuid;
begin
  if uid is null then raise exception 'Not authenticated' using errcode = '28000'; end if;
  if p_file_name is null or char_length(btrim(p_file_name)) not between 1 and 255 then
    raise exception 'Document filename must be between 1 and 255 characters';
  end if;

  select * into p from public.professional_profiles where user_id = uid for update;
  if not found then raise exception 'No professional profile' using errcode = 'P0002'; end if;
  if p.verification_status not in ('draft', 'rejected', 'more_info_required') then
    raise exception 'Documents cannot be changed while status is %', p.verification_status;
  end if;
  if p_path is null or p_path !~* ('^' || uid::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|jpeg|png|webp|pdf)$') then
    raise exception 'Document path must be a supported file in your own folder' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.verification_submissions s
     where p_path = any(s.document_paths)
  ) then
    raise exception 'A submitted verification document cannot be registered as a draft';
  end if;

  select professional_id into existing_professional
    from public.verification_document_drafts where object_path = p_path;
  if found then
    if existing_professional <> p.id then
      raise exception 'Document path belongs to another professional' using errcode = '42501';
    end if;
    update public.verification_document_drafts
       set file_name = btrim(p_file_name)
     where object_path = p_path;
    return;
  end if;

  if (select count(*) from public.verification_document_drafts where professional_id = p.id) >= 5 then
    raise exception 'At most 5 documents';
  end if;
  insert into public.verification_document_drafts (object_path, professional_id, file_name)
  values (p_path, p.id, btrim(p_file_name));
end $$;

create function public.mark_verification_document_draft_deleting(p_path text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  p public.professional_profiles;
begin
  if uid is null then raise exception 'Not authenticated' using errcode = '28000'; end if;
  select * into p from public.professional_profiles where user_id = uid for update;
  if not found then raise exception 'No professional profile' using errcode = 'P0002'; end if;
  if p.verification_status not in ('draft', 'rejected', 'more_info_required') then
    raise exception 'Documents cannot be changed while status is %', p.verification_status;
  end if;
  update public.verification_document_drafts set state = 'deleting'
   where professional_id = p.id and object_path = p_path;
end $$;

create function public.delete_verification_document_draft(p_path text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  p public.professional_profiles;
begin
  if uid is null then raise exception 'Not authenticated' using errcode = '28000'; end if;
  select * into p from public.professional_profiles where user_id = uid for update;
  if not found then raise exception 'No professional profile' using errcode = 'P0002'; end if;
  if p.verification_status not in ('draft', 'rejected', 'more_info_required') then
    raise exception 'Documents cannot be changed while status is %', p.verification_status;
  end if;
  if not exists (
    select 1 from public.verification_document_drafts d
     where d.object_path = p_path and d.professional_id = p.id and d.state = 'deleting'
  ) then
    raise exception 'Draft document is not marked for deletion';
  end if;
  if exists (
    select 1 from storage.objects o
     where o.bucket_id = 'verification-docs' and o.name = p_path
  ) then
    raise exception 'Storage object still exists; remove it before finalizing';
  end if;
  delete from public.verification_document_drafts
   where professional_id = p.id and object_path = p_path and state = 'deleting';
  if not found then raise exception 'Draft document could not be finalized'; end if;
end $$;

create or replace function public.submit_for_verification(p_document_paths text[] default '{}') returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  p public.professional_profiles;
  missing text[] := '{}';
  path text;
  sub_id uuid;
  submitted_count integer := cardinality(coalesce(p_document_paths, '{}'));
begin
  if uid is null then raise exception 'Not authenticated' using errcode = '28000'; end if;
  select * into p from public.professional_profiles where user_id = uid for update;
  if not found then raise exception 'No professional profile' using errcode = 'P0002'; end if;
  if p.verification_status not in ('draft', 'rejected', 'more_info_required') then
    raise exception 'Profile cannot be submitted while status is %', p.verification_status;
  end if;

  if p.category_id is null then missing := array_append(missing, 'category'); end if;
  if p.title is null then missing := array_append(missing, 'title'); end if;
  if p.bio is null or char_length(p.bio) < 30 then missing := array_append(missing, 'bio (min 30 characters)'); end if;
  if p.years_experience is null then missing := array_append(missing, 'years of experience'); end if;
  if not exists (select 1 from public.professional_skills where professional_id = p.id) then missing := array_append(missing, 'at least one skill'); end if;
  if not exists (select 1 from public.professional_locations where professional_id = p.id) then missing := array_append(missing, 'at least one service location'); end if;
  if cardinality(missing) > 0 then
    raise exception 'Profile incomplete: %', array_to_string(missing, ', ');
  end if;

  if submitted_count > 5 then raise exception 'At most 5 documents'; end if;
  if exists (select 1 from unnest(coalesce(p_document_paths, '{}')) as requested(path) where requested.path is null)
     or (select count(distinct requested.path) from unnest(coalesce(p_document_paths, '{}')) as requested(path)) <> submitted_count then
    raise exception 'Document paths must be unique and non-null';
  end if;
  foreach path in array coalesce(p_document_paths, '{}') loop
    if path !~* ('^' || uid::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|jpeg|png|webp|pdf)$') then
      raise exception 'Document path must be inside your own folder' using errcode = '42501';
    end if;
    if not exists (
      select 1 from storage.objects o
       where o.bucket_id = 'verification-docs' and o.name = path
    ) then
      raise exception 'Verification document object does not exist';
    end if;
  end loop;

  if (select count(*) from public.verification_document_drafts where professional_id = p.id) <> submitted_count
     or exists (
       select 1 from public.verification_document_drafts d
        where d.professional_id = p.id and (d.state <> 'ready' or not (d.object_path = any(coalesce(p_document_paths, '{}'))))
     ) then
    raise exception 'Document list does not match saved drafts';
  end if;

  update public.professional_profiles
     set verification_status = 'pending_review', submitted_at = now(), review_feedback = null
   where id = p.id;
  insert into public.verification_submissions (professional_id, status, document_paths)
  values (p.id, 'pending_review', coalesce(p_document_paths, '{}'))
  returning id into sub_id;
  delete from public.verification_document_drafts where professional_id = p.id;

  perform public.notify(ur.user_id, 'verification_submitted', 'Profile awaiting review',
    coalesce(p.title, 'A professional') || ' submitted a profile for verification.', '/dashboard/admin/verification')
  from public.user_roles ur where ur.role = 'admin';
  return sub_id;
end $$;

revoke execute on function public.save_verification_document_draft(text, text) from public, anon, authenticated;
revoke execute on function public.mark_verification_document_draft_deleting(text) from public, anon, authenticated;
revoke execute on function public.delete_verification_document_draft(text) from public, anon, authenticated;
revoke execute on function public.submit_for_verification(text[]) from public, anon, authenticated;
grant execute on function public.save_verification_document_draft(text, text) to authenticated;
grant execute on function public.mark_verification_document_draft_deleting(text) to authenticated;
grant execute on function public.delete_verification_document_draft(text) to authenticated;
grant execute on function public.submit_for_verification(text[]) to authenticated;