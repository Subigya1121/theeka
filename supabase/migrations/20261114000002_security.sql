-- Theeka Phase 2 · Migration 2/3 · Roles, functions, Row Level Security, grants, public directory
-- Principle: deny by default. Tables get only the privileges listed here, then RLS narrows rows.
-- Anything sensitive (roles, verification decisions, request status, notifications) can ONLY be
-- changed through the SECURITY DEFINER functions below, never by direct client writes.

-- ---------- Start from zero privileges (Supabase grants broad defaults to anon/authenticated) ----------
revoke all on all tables in schema public from anon, authenticated;

-- ---------- Helper functions (used inside policies) ----------
create function public.has_role(_role public.app_role) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role = _role)
$$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.has_role('admin')
$$;

create function public.my_professional_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.professional_profiles where user_id = (select auth.uid())
$$;

create function public.owns_professional(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.professional_profiles where id = pid and user_id = (select auth.uid()))
$$;

create function public.is_verified_professional(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.professional_profiles where id = pid and verification_status = 'verified')
$$;

create function public.can_view_request(rid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.service_requests r
    where r.id = rid
      and (r.customer_id = (select auth.uid())
           or r.professional_id = public.my_professional_id()
           or public.is_admin())
  )
$$;

-- Internal notification writer: callable only by other SECURITY DEFINER functions (no client grant).
create function public.notify(p_user uuid, p_type text, p_title text, p_body text, p_link text) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, type, title, body, link) values (p_user, p_type, p_title, p_body, p_link)
$$;

-- ---------- New accounts: profile + customer role. Roles are NEVER read from client metadata. ----------
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120));
  insert into public.user_roles (user_id, role) values (new.id, 'customer');
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Enable RLS everywhere ----------
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.professional_categories enable row level security;
alter table public.professional_profiles enable row level security;
alter table public.professional_skills enable row level security;
alter table public.professional_locations enable row level security;
alter table public.professional_availability enable row level security;
alter table public.professional_portfolio enable row level security;
alter table public.verification_submissions enable row level security;
alter table public.verification_internal_notes enable row level security;
alter table public.service_requests enable row level security;
alter table public.request_status_history enable row level security;
alter table public.saved_professionals enable row level security;
alter table public.notifications enable row level security;

-- ---------- profiles ----------
grant select on public.profiles to authenticated;
grant update (full_name, phone, avatar_path) on public.profiles to authenticated;
create policy profiles_select_own on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_select_admin on public.profiles for select to authenticated
  using (public.is_admin());
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- ---------- user_roles: read-only for clients ----------
grant select on public.user_roles to authenticated;
create policy user_roles_select on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

-- ---------- categories: public read, admin write ----------
grant select on public.professional_categories to anon, authenticated;
grant insert, update, delete on public.professional_categories to authenticated;
create policy categories_select on public.professional_categories for select to anon, authenticated
  using (is_active or public.is_admin());
create policy categories_admin_write on public.professional_categories for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- professional_profiles: owner/admin only. The public reads the directory view. ----------
grant select on public.professional_profiles to authenticated;
-- Column-level grant: verification_status, review_feedback, reviewed_*, submitted_at are NOT updatable by clients.
grant update (category_id, title, bio, service_description, years_experience, languages, availability, contact_preference)
  on public.professional_profiles to authenticated;
create policy pro_profiles_select_own on public.professional_profiles for select to authenticated
  using (user_id = (select auth.uid()));
create policy pro_profiles_select_admin on public.professional_profiles for select to authenticated
  using (public.is_admin());
create policy pro_profiles_update_own on public.professional_profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------- Child tables: public can read rows of VERIFIED professionals; owners manage their own ----------
do $$
declare t text;
begin
  foreach t in array array['professional_skills', 'professional_locations', 'professional_availability', 'professional_portfolio']
  loop
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format('grant insert, update, delete on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to anon, authenticated using (public.is_verified_professional(professional_id))', t || '_select_public', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.owns_professional(professional_id) or public.is_admin())', t || '_select_own', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.owns_professional(professional_id))', t || '_insert_own', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.owns_professional(professional_id)) with check (public.owns_professional(professional_id))', t || '_update_own', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.owns_professional(professional_id))', t || '_delete_own', t);
  end loop;
end $$;

-- ---------- Verification (read-only for clients; changes via functions) ----------
grant select on public.verification_submissions to authenticated;
create policy verification_select on public.verification_submissions for select to authenticated
  using (public.owns_professional(professional_id) or public.is_admin());

grant select on public.verification_internal_notes to authenticated;
create policy internal_notes_admin_only on public.verification_internal_notes for select to authenticated
  using (public.is_admin());

-- ---------- service_requests: customers create; status changes only through update_request_status() ----------
grant select, insert on public.service_requests to authenticated;
create policy requests_select on public.service_requests for select to authenticated
  using (customer_id = (select auth.uid())
         or professional_id = public.my_professional_id()
         or public.is_admin());
create policy requests_insert_own on public.service_requests for insert to authenticated
  with check (customer_id = (select auth.uid())
              and status = 'pending'
              and (professional_id is null
                   or (public.is_verified_professional(professional_id)
                       and professional_id is distinct from public.my_professional_id())));

grant select on public.request_status_history to authenticated;
create policy history_select on public.request_status_history for select to authenticated
  using (public.can_view_request(request_id));

-- ---------- saved professionals ----------
grant select, insert, delete on public.saved_professionals to authenticated;
create policy saved_select_own on public.saved_professionals for select to authenticated
  using (user_id = (select auth.uid()));
create policy saved_insert_own on public.saved_professionals for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_verified_professional(professional_id));
create policy saved_delete_own on public.saved_professionals for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------- notifications: users read their own and may only set read_at ----------
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
create policy notifications_select_own on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_update_own on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notifications_delete_own on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------- Request lifecycle: record history + notify on creation ----------
create function public.on_request_created() returns trigger
language plpgsql security definer set search_path = '' as $$
declare pro_user uuid;
begin
  insert into public.request_status_history (request_id, from_status, to_status, changed_by)
  values (new.id, null, 'pending', new.customer_id);
  if new.professional_id is not null then
    select user_id into pro_user from public.professional_profiles where id = new.professional_id;
    perform public.notify(pro_user, 'request_new', 'New service request',
      'You have a new request: ' || new.title, '/dashboard/professional/requests');
  end if;
  return new;
end $$;

create trigger service_requests_after_insert after insert on public.service_requests
  for each row execute function public.on_request_created();

-- ---------- RPC: become a professional (creates a DRAFT profile; grants nothing public) ----------
create function public.become_professional() returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); pid uuid;
begin
  if uid is null then raise exception 'Not authenticated' using errcode = '28000'; end if;
  insert into public.user_roles (user_id, role) values (uid, 'professional') on conflict do nothing;
  insert into public.professional_profiles (user_id) values (uid) on conflict (user_id) do nothing;
  select id into pid from public.professional_profiles where user_id = uid;
  return pid;
end $$;

-- ---------- RPC: submit profile for review ----------
create function public.submit_for_verification(p_document_paths text[] default '{}') returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  p public.professional_profiles;
  missing text[] := '{}';
  path text;
  sub_id uuid;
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

  if cardinality(coalesce(p_document_paths, '{}')) > 5 then raise exception 'At most 5 documents'; end if;
  foreach path in array coalesce(p_document_paths, '{}') loop
    if left(path, char_length(uid::text) + 1) <> uid::text || '/' then
      raise exception 'Document path must be inside your own folder' using errcode = '42501';
    end if;
  end loop;

  update public.professional_profiles
     set verification_status = 'pending_review', submitted_at = now(), review_feedback = null
   where id = p.id;
  insert into public.verification_submissions (professional_id, status, document_paths)
  values (p.id, 'pending_review', coalesce(p_document_paths, '{}'))
  returning id into sub_id;

  perform public.notify(ur.user_id, 'verification_submitted', 'Profile awaiting review',
    coalesce(p.title, 'A professional') || ' submitted a profile for verification.', '/dashboard/admin/verification')
  from public.user_roles ur where ur.role = 'admin';
  return sub_id;
end $$;

-- ---------- RPC: admin decision (the ONLY way verification_status becomes verified/rejected) ----------
create function public.review_professional(
  p_professional_id uuid,
  p_decision public.verification_status,
  p_feedback text default null,
  p_internal_note text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  p public.professional_profiles;
begin
  if uid is null or not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if p_decision not in ('verified', 'rejected', 'more_info_required') then
    raise exception 'Decision must be verified, rejected or more_info_required';
  end if;
  if p_decision in ('rejected', 'more_info_required') and coalesce(btrim(p_feedback), '') = '' then
    raise exception 'Feedback is required for this decision';
  end if;
  select * into p from public.professional_profiles where id = p_professional_id for update;
  if not found then raise exception 'Professional not found' using errcode = 'P0002'; end if;
  if p.user_id = uid then raise exception 'You cannot review your own profile' using errcode = '42501'; end if;
  if p.verification_status <> 'pending_review' then
    raise exception 'Only profiles pending review can be decided (current: %)', p.verification_status;
  end if;

  update public.professional_profiles
     set verification_status = p_decision, review_feedback = nullif(btrim(p_feedback), ''),
         reviewed_by = uid, reviewed_at = now()
   where id = p.id;
  update public.verification_submissions
     set status = p_decision, feedback = nullif(btrim(p_feedback), ''), decided_at = now(), decided_by = uid
   where id = (select id from public.verification_submissions
               where professional_id = p.id and status = 'pending_review'
               order by submitted_at desc limit 1);
  if coalesce(btrim(p_internal_note), '') <> '' then
    insert into public.verification_internal_notes (professional_id, author_id, note)
    values (p.id, uid, btrim(p_internal_note));
  end if;
  perform public.notify(p.user_id, 'verification_' || p_decision::text,
    case p_decision when 'verified' then 'Profile verified'
                    when 'rejected' then 'Profile not approved'
                    else 'More information required' end,
    nullif(btrim(p_feedback), ''), '/dashboard/professional/verification');
end $$;

-- ---------- RPC: request status transitions (validated per actor) ----------
create function public.update_request_status(
  p_request_id uuid,
  p_new_status public.request_status,
  p_message text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  r public.service_requests;
  actor text;
  allowed boolean;
  pro_user uuid;
  msg text := nullif(btrim(p_message), '');
begin
  if uid is null then raise exception 'Not authenticated' using errcode = '28000'; end if;
  select * into r from public.service_requests where id = p_request_id for update;
  if not found then raise exception 'Request not found' using errcode = 'P0002'; end if;
  if r.customer_id = uid then actor := 'customer';
  elsif r.professional_id is not null and r.professional_id = public.my_professional_id() then actor := 'professional';
  else raise exception 'Request not found' using errcode = 'P0002';
  end if;

  if actor = 'professional' then
    allowed := (r.status = 'pending' and p_new_status in ('accepted', 'declined', 'more_info_required'))
            or (r.status = 'more_info_required' and p_new_status in ('accepted', 'declined'))
            or (r.status = 'accepted' and p_new_status = 'completed');
  else
    allowed := (r.status in ('pending', 'more_info_required', 'accepted') and p_new_status = 'cancelled')
            or (r.status = 'more_info_required' and p_new_status = 'pending');
  end if;
  if not allowed then
    raise exception 'A % cannot change a request from % to %', actor, r.status, p_new_status;
  end if;
  if p_new_status = 'more_info_required' and msg is null then
    raise exception 'Please say what information is needed';
  end if;
  if actor = 'customer' and p_new_status = 'pending' and msg is null then
    raise exception 'Please add the requested information';
  end if;

  update public.service_requests set status = p_new_status where id = r.id;
  insert into public.request_status_history (request_id, from_status, to_status, changed_by, message)
  values (r.id, r.status, p_new_status, uid, msg);

  if actor = 'professional' then
    perform public.notify(r.customer_id, 'request_' || p_new_status::text,
      case p_new_status when 'accepted' then 'Request accepted'
                        when 'declined' then 'Request declined'
                        when 'more_info_required' then 'More information requested'
                        else 'Request completed' end,
      r.title, '/dashboard/customer/requests');
  elsif r.professional_id is not null then
    select user_id into pro_user from public.professional_profiles where id = r.professional_id;
    perform public.notify(pro_user, 'request_' || p_new_status::text,
      case p_new_status when 'cancelled' then 'Request cancelled' else 'Customer replied' end,
      r.title, '/dashboard/professional/requests');
  end if;
end $$;

-- ---------- Public directory: VERIFIED professionals only, whitelisted columns only ----------
-- Runs with the view owner's rights on purpose (so it can join private profile names), exposing
-- no phone, email, review feedback or internal fields. Supabase's linter flags definer views; this one is intentional.
create view public.professional_directory as
select
  pp.id,
  p.full_name,
  p.avatar_path,
  pp.title,
  pp.category_id,
  pc.slug as category_slug,
  pc.name as category_name,
  pp.bio,
  pp.service_description,
  pp.years_experience,
  pp.languages,
  pp.availability,
  coalesce((select array_agg(s.skill order by s.skill) from public.professional_skills s where s.professional_id = pp.id), '{}') as skills,
  coalesce((select jsonb_agg(jsonb_build_object('district', l.district, 'area', l.area) order by l.district) from public.professional_locations l where l.professional_id = pp.id), '[]'::jsonb) as locations,
  pp.created_at
from public.professional_profiles pp
join public.profiles p on p.id = pp.user_id
left join public.professional_categories pc on pc.id = pp.category_id
where pp.verification_status = 'verified';

revoke all on public.professional_directory from anon, authenticated;
grant select on public.professional_directory to anon, authenticated;

-- ---------- Function privileges (must run AFTER every function above exists) ----------
-- Supabase's default privileges grant EXECUTE on new functions to anon/authenticated, so strip them all,
-- then grant back only what clients are meant to call. notify(), handle_new_user() and the trigger
-- functions stay uncallable by clients.
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function
  public.has_role(public.app_role), public.is_admin(), public.my_professional_id(),
  public.owns_professional(uuid), public.is_verified_professional(uuid), public.can_view_request(uuid)
  to anon, authenticated;

grant execute on function
  public.become_professional(), public.submit_for_verification(text[]),
  public.review_professional(uuid, public.verification_status, text, text),
  public.update_request_status(uuid, public.request_status, text)
  to authenticated;
