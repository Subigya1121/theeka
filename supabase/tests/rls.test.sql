-- Theeka Phase 2 · RLS and workflow tests (run on a LOCAL database after the bootstrap, migrations and seed).
-- Each DO block is one scenario; a failed assertion aborts with "FAIL: ...". Passing prints "PASS: ...".

create schema if not exists t;
grant usage on schema t to public;
create or replace function t.as_user(u uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u::text, true); execute 'set local role authenticated'; end $$;
create or replace function t.as_anon() returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', '', true); execute 'set local role anon'; end $$;
create or replace function t.reset() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true); end $$;
create or replace function t.ok(cond boolean, label text) returns void language plpgsql as $$
begin if cond then raise notice 'PASS: %', label; else raise exception 'FAIL: %', label; end if; end $$;
create or replace function t.fails(stmt text, label text, expect_state text default null) returns void language plpgsql as $$
declare st text;
begin
  begin
    execute stmt;
  exception when others then
    get stacked diagnostics st = returned_sqlstate;
    if expect_state is null or st = expect_state then raise notice 'PASS: % (sqlstate %)', label, st; return; end if;
    raise exception 'FAIL: % (expected sqlstate %, got %)', label, expect_state, st;
  end;
  raise exception 'FAIL: % (statement unexpectedly succeeded)', label;
end $$;
create or replace function t.n(stmt text) returns bigint language plpgsql as $$
declare c bigint; begin execute 'select count(*) from (' || stmt || ') q' into c; return c; end $$;

-- ids (a0000000-...-0001 to 0006): 01 A, 02 B customers · 03 P1, 04 P2 professionals · 05 admin · 06 EVE (metadata trick). Original: A,B customers · P1,P2 professionals · ADM admin · EVE tries to self-grant admin through signup metadata

-- 1 · Signup ---------------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', 'a@test', '{"full_name":"Customer A"}'), ('a0000000-0000-0000-0000-000000000002', 'b@test', '{"full_name":"Customer B"}'),
  ('a0000000-0000-0000-0000-000000000003', 'p1@test', '{"full_name":"Pro One"}'), ('a0000000-0000-0000-0000-000000000004', 'p2@test', '{"full_name":"Pro Two"}'),
  ('a0000000-0000-0000-0000-000000000005', 'adm@test', '{"full_name":"Admin"}'),
  ('a0000000-0000-0000-0000-000000000006', 'eve@test', '{"full_name":"Eve","role":"admin","roles":["admin"],"app_role":"admin"}');
do $$ begin
  perform t.ok((select count(*) from public.profiles) = 6, 'signup creates a profile for each user');
  perform t.ok((select count(*) from public.user_roles where role = 'customer') = 6, 'every new user gets the customer role');
  perform t.ok((select count(*) from public.user_roles where role = 'admin') = 0, 'signup metadata cannot grant admin');
end $$;
-- Admin is granted out-of-band (SQL editor / service role), exactly as documented
insert into public.user_roles (user_id, role) values ('a0000000-0000-0000-0000-000000000005', 'admin');

-- 2 · Roles cannot be changed by clients -------------------------------------------------------
do $$ begin
  perform t.as_user('a0000000-0000-0000-0000-000000000001');
  perform t.fails($q$insert into public.user_roles (user_id, role) values ('a0000000-0000-0000-0000-000000000001','admin')$q$, 'user cannot insert own admin role', '42501');
  perform t.fails($q$update public.user_roles set role = 'admin' where user_id = 'a0000000-0000-0000-0000-000000000001'$q$, 'user cannot update roles', '42501');
  perform t.fails($q$delete from public.user_roles$q$, 'user cannot delete roles', '42501');
  perform t.ok(t.n('select 1 from public.user_roles') = 1, 'user sees only their own role row');
  perform t.reset();
  perform t.as_anon();
  perform t.fails('select * from public.user_roles', 'anonymous cannot read roles', '42501');
  perform t.reset();
end $$;

-- 3 · Profile isolation ------------------------------------------------------------------------
do $$ declare n int; begin
  perform t.as_user('a0000000-0000-0000-0000-000000000001');
  update public.profiles set full_name = 'Hacked' where id = 'a0000000-0000-0000-0000-000000000002'; get diagnostics n = row_count;
  perform t.ok(n = 0, 'user cannot update another user''s profile');
  update public.profiles set full_name = 'Customer A', phone = '9800000001' where id = 'a0000000-0000-0000-0000-000000000001'; get diagnostics n = row_count;
  perform t.ok(n = 1, 'user can update own profile');
  perform t.ok(t.n('select 1 from public.profiles') = 1, 'user can read only own profile');
  perform t.reset();
  perform t.as_anon();
  perform t.fails('select * from public.profiles', 'anonymous cannot read profiles', '42501');
  perform t.reset();
  perform t.as_user('a0000000-0000-0000-0000-000000000005');
  perform t.ok(t.n('select 1 from public.profiles') = 6, 'admin can read all profiles');
  perform t.reset();
end $$;

-- 4 · Becoming a professional ----------------------------------------------------------------------
do $$ begin
  perform t.as_user('a0000000-0000-0000-0000-000000000003'); perform public.become_professional(); perform t.reset();
  perform t.as_user('a0000000-0000-0000-0000-000000000004'); perform public.become_professional(); perform public.become_professional(); perform t.reset();
  perform t.ok((select count(*) from public.professional_profiles) = 2, 'become_professional creates one draft profile each (idempotent)');
  perform t.ok((select count(*) from public.user_roles where role = 'professional') = 2, 'professional role granted by the function');
  perform t.as_anon();
  perform t.ok(t.n('select 1 from public.professional_directory') = 0, 'draft profiles are not in the public directory');
  perform t.fails('select * from public.professional_profiles', 'anonymous cannot read professional_profiles table', '42501');
  perform t.reset();
  perform t.as_user('a0000000-0000-0000-0000-000000000001');
  perform t.ok(t.n('select 1 from public.professional_profiles') = 0, 'a customer cannot see other people''s draft profiles');
  perform t.reset();
end $$;

-- 5 · Professionals cannot touch verification fields -------------------------------------------------
do $$ declare n int; begin
  perform t.as_user('a0000000-0000-0000-0000-000000000003');
  perform t.fails($q$update public.professional_profiles set verification_status = 'verified'$q$, 'professional cannot self-verify', '42501');
  perform t.fails($q$update public.professional_profiles set review_feedback = 'great'$q$, 'professional cannot edit review feedback', '42501');
  perform t.fails($q$insert into public.professional_profiles (user_id) values ('a0000000-0000-0000-0000-000000000001')$q$, 'professional cannot insert profiles directly', '42501');
  update public.professional_profiles set title = 'Residential Civil Engineer', bio = repeat('Experienced residential engineer. ', 3),
    years_experience = 8, category_id = (select id from public.professional_categories where slug = 'civil-engineers'),
    languages = array['Nepali','English'] where user_id = 'a0000000-0000-0000-0000-000000000003'; get diagnostics n = row_count;
  perform t.ok(n = 1, 'professional can edit allowed profile fields');
  perform t.reset();
end $$;

-- 6 · Child tables + submission rules ------------------------------------------------------------------------
do $$ declare p1 uuid; p2 uuid; begin
  select id into p1 from public.professional_profiles where user_id = 'a0000000-0000-0000-0000-000000000003';
  select id into p2 from public.professional_profiles where user_id = 'a0000000-0000-0000-0000-000000000004';
  perform t.as_user('a0000000-0000-0000-0000-000000000003');
  perform t.fails('select public.submit_for_verification()', 'incomplete profile cannot be submitted', 'P0001');
  insert into public.professional_skills (professional_id, skill) values (p1, 'Structural design');
  insert into public.professional_locations (professional_id, district, area) values (p1, 'Kathmandu', 'Baneshwor');
  perform t.fails(format($q$insert into public.professional_skills (professional_id, skill) values (%L, 'Sneaky')$q$, p2), 'cannot add skills to another professional''s profile', '42501');
  perform t.fails(format($q$insert into public.professional_skills (professional_id, skill) values (%L, 'Structural design')$q$, p1), 'duplicate skill rejected', '23505');
  perform t.ok(t.n('select 1 from public.professional_skills') = 1, 'owner sees own skills');
  perform public.submit_for_verification();
  perform t.ok((select verification_status from public.professional_profiles where user_id = 'a0000000-0000-0000-0000-000000000003') = 'pending_review', 'complete profile moves to pending_review');
  perform t.fails('select public.submit_for_verification()', 'cannot submit twice while pending', 'P0001');
  perform t.reset();
  perform t.ok((select count(*) from public.verification_submissions) = 1, 'a submission row was recorded');
  perform t.ok((select count(*) from public.notifications where user_id = 'a0000000-0000-0000-0000-000000000005' and type = 'verification_submitted') = 1, 'admins are notified of new submissions');
  perform t.as_user('a0000000-0000-0000-0000-000000000004');
  perform t.ok(t.n('select 1 from public.professional_skills') = 0, 'other professional cannot see unverified skills');
  perform t.reset();
end $$;

-- 7 · Verification decisions are admin-only --------------------------------------------------------------------
do $$ declare p1 uuid; begin
  select id into p1 from public.professional_profiles where user_id = 'a0000000-0000-0000-0000-000000000003';
  perform t.as_user('a0000000-0000-0000-0000-000000000003');
  perform t.fails(format($q$select public.review_professional(%L, 'verified')$q$, p1), 'professional cannot approve themselves via RPC', '42501');
  perform t.reset();
  perform t.as_user('a0000000-0000-0000-0000-000000000001');
  perform t.fails(format($q$select public.review_professional(%L, 'verified')$q$, p1), 'customer cannot approve a professional', '42501');
  perform t.reset();
  perform t.as_user('a0000000-0000-0000-0000-000000000006');
  perform t.fails(format($q$select public.review_professional(%L, 'verified')$q$, p1), 'user who tried metadata trick is not admin', '42501');
  perform t.reset();
  perform t.as_user('a0000000-0000-0000-0000-000000000005');
  perform t.fails(format($q$select public.review_professional(%L, 'rejected')$q$, p1), 'rejection requires feedback', 'P0001');
  perform public.review_professional(p1, 'verified', 'Credentials checked in person.', 'Met at office, ID seen, no copy kept.');
  perform t.ok(t.n('select 1 from public.verification_internal_notes') = 1, 'admin can read internal notes');
  perform t.reset();
  perform t.ok((select verification_status from public.professional_profiles where id = p1) = 'verified', 'admin approval sets verified');
  perform t.as_user('a0000000-0000-0000-0000-000000000003');
  perform t.ok(t.n('select 1 from public.verification_internal_notes') = 0, 'professional cannot read internal notes');
  perform t.ok((select review_feedback from public.professional_profiles where user_id = 'a0000000-0000-0000-0000-000000000003') = 'Credentials checked in person.', 'professional sees reviewer feedback');
  perform t.ok(t.n($q$select 1 from public.notifications where type = 'verification_verified'$q$) = 1, 'professional notified of decision');
  perform t.reset();
  perform t.as_anon();
  perform t.ok(t.n('select 1 from public.professional_directory') = 1, 'verified professional appears in public directory');
  perform t.ok(t.n('select 1 from public.professional_skills') = 1, 'public can read skills of verified professional');
  perform t.ok((select skills_text from public.professional_directory limit 1) like '%Structural design%', 'directory exposes searchable skills_text');
  perform t.ok((select locations_text from public.professional_directory limit 1) like '%Kathmandu%Baneshwor%', 'directory exposes searchable locations_text');
  perform t.ok(not exists (select 1 from information_schema.columns where table_name = 'professional_directory' and column_name in ('phone','email','user_id','review_feedback')), 'directory view exposes no private columns');
  perform t.reset();
end $$;

-- 8 · Second professional: more-info loop and document path rules ---------------------------------------------------
do $$ declare p2 uuid; i int; n int; extra_path text; legacy_path text := 'a0000000-0000-0000-0000-000000000004/legacy-orphan.pdf'; doc_path text := 'a0000000-0000-0000-0000-000000000004/123e4567-e89b-12d3-a456-426614174000.pdf'; begin
  select id into p2 from public.professional_profiles where user_id = 'a0000000-0000-0000-0000-000000000004';
  perform t.as_user('a0000000-0000-0000-0000-000000000004');
  update public.professional_profiles set title = 'Licensed Electrician', bio = repeat('Wiring and safety inspections. ', 2), years_experience = 5,
    category_id = (select id from public.professional_categories where slug = 'electricians') where user_id = 'a0000000-0000-0000-0000-000000000004';
  insert into public.professional_skills (professional_id, skill) values (p2, 'House wiring');
  insert into public.professional_locations (professional_id, district) values (p2, 'Lalitpur');
  insert into storage.objects (bucket_id, name, created_at) values ('verification-docs', legacy_path, '2026-12-09 00:00:00+00');
  delete from storage.objects where bucket_id = 'verification-docs' and name = legacy_path;
  get diagnostics n = row_count;
  perform t.ok(n = 1, 'owner can explicitly clean a pre-migration unsubmitted orphan');
  insert into storage.objects (bucket_id, name, created_at) values ('verification-docs', legacy_path, '2026-12-10 00:00:00+00');
  delete from storage.objects where bucket_id = 'verification-docs' and name = legacy_path;
  get diagnostics n = row_count;
  perform t.ok(n = 0, 'new or cutoff-day unregistered objects are not legacy-delete eligible');
  perform t.reset();
  delete from storage.objects where bucket_id = 'verification-docs' and name = legacy_path;
  perform t.as_user('a0000000-0000-0000-0000-000000000004');
  perform t.fails($q$select public.submit_for_verification(array['a0000000-0000-0000-0000-000000000003/id.pdf'])$q$, 'cannot attach documents from someone else''s folder', '42501');
  perform t.fails($q$select public.save_verification_document_draft('a0000000-0000-0000-0000-000000000003/123e4567-e89b-12d3-a456-426614174000.pdf', 'other.pdf')$q$, 'cannot save another professional''s path', '42501');
  perform t.fails($q$select public.save_verification_document_draft('a0000000-0000-0000-0000-000000000004/nested/123e4567-e89b-12d3-a456-426614174000.pdf', 'nested.pdf')$q$, 'nested and malformed object paths are rejected', '42501');
  perform public.save_verification_document_draft(doc_path, 'license.pdf');
  perform t.fails(format($q$select public.submit_for_verification(array[%L])$q$, doc_path), 'nonexistent storage object cannot be submitted', 'P0001');
  insert into storage.objects (bucket_id, name) values ('portfolio', doc_path);
  perform t.fails(format($q$select public.submit_for_verification(array[%L])$q$, doc_path), 'same path in another bucket cannot be submitted', 'P0001');
  delete from storage.objects where bucket_id = 'portfolio' and name = doc_path;
  insert into storage.objects (bucket_id, name) values ('verification-docs', doc_path);
  delete from storage.objects where bucket_id = 'verification-docs' and name = doc_path;
  get diagnostics n = row_count;
  perform t.ok(n = 0, 'owner cannot directly delete an unmarked verification draft');
  perform t.fails(format($q$select public.delete_verification_document_draft(%L)$q$, doc_path), 'ready draft cannot be finalized', 'P0001');
  perform public.mark_verification_document_draft_deleting(doc_path);
  perform t.fails(format($q$select public.submit_for_verification(array[%L])$q$, doc_path), 'document pending removal cannot be submitted', 'P0001');
  delete from storage.objects where bucket_id = 'verification-docs' and name = doc_path;
  get diagnostics n = row_count;
  perform t.ok(n = 1, 'owner can remove an explicitly marked draft through storage RLS');
  perform public.delete_verification_document_draft(doc_path);
  perform public.save_verification_document_draft(doc_path, 'license.pdf');
  insert into storage.objects (bucket_id, name) values ('verification-docs', doc_path);
  perform public.mark_verification_document_draft_deleting(doc_path);
  perform t.fails(format($q$select public.delete_verification_document_draft(%L)$q$, doc_path), 'finalization fails while storage object exists', 'P0001');
  delete from storage.objects where bucket_id = 'verification-docs' and name = doc_path;
  get diagnostics n = row_count;
  perform t.ok(n = 1, 'marked draft object can be physically removed');
  perform public.delete_verification_document_draft(doc_path);
  perform t.ok(t.n('select 1 from public.verification_document_drafts') = 0, 'finalization succeeds after actual object deletion');
  perform public.save_verification_document_draft(doc_path, 'license.pdf');
  insert into storage.objects (bucket_id, name) values ('verification-docs', doc_path);
  perform t.fails(format($q$select public.submit_for_verification(array[%L,%L,%L,%L,%L,%L])$q$, doc_path, doc_path, doc_path, doc_path, doc_path, doc_path), 'submission preserves five-document maximum', 'P0001');
  for i in 1..4 loop
    extra_path := 'a0000000-0000-0000-0000-000000000004/123e4567-e89b-12d3-a456-42661417400' || i::text || '.pdf';
    perform public.save_verification_document_draft(extra_path, 'extra-' || i::text || '.pdf');
  end loop;
  perform t.fails($q$select public.save_verification_document_draft('a0000000-0000-0000-0000-000000000004/123e4567-e89b-12d3-a456-426614174099.pdf', 'sixth.pdf')$q$, 'draft registry enforces five-document maximum', 'P0001');
  for i in 1..4 loop
    extra_path := 'a0000000-0000-0000-0000-000000000004/123e4567-e89b-12d3-a456-42661417400' || i::text || '.pdf';
    perform public.mark_verification_document_draft_deleting(extra_path);
    perform public.delete_verification_document_draft(extra_path);
  end loop;
  perform t.ok(t.n('select 1 from public.verification_document_drafts') = 1, 'professional can read own draft reference');
  perform t.ok(t.n('select 1 from public.storage.objects where bucket_id = ''verification-docs''') = 1, 'the private storage object exists for submission validation');
  perform t.reset();
  perform t.as_user('a0000000-0000-0000-0000-000000000003');
  perform t.ok(t.n('select 1 from public.verification_document_drafts') = 0, 'another professional cannot read draft references');
  perform t.reset();
  perform t.as_user('a0000000-0000-0000-0000-000000000004');
  perform public.submit_for_verification(array[doc_path]);
  perform t.ok((select document_paths = array[doc_path] from public.verification_submissions where professional_id = p2 order by submitted_at desc limit 1), 'submitted paths are associated with the verification request');
  perform t.ok(t.n('select 1 from public.verification_document_drafts') = 0, 'successful submission consumes draft references');
  perform t.reset();
  insert into public.verification_document_drafts (object_path, professional_id, file_name, state)
  values (doc_path, p2, 'forged-draft.pdf', 'deleting');
  perform t.as_user('a0000000-0000-0000-0000-000000000004');
  delete from storage.objects where bucket_id = 'verification-docs' and name = doc_path;
  get diagnostics n = row_count;
  perform t.ok(n = 0, 'historical submitted path cannot be deleted even with a deleting draft row');
  perform t.reset();
  delete from public.verification_document_drafts where object_path = doc_path;
  perform t.as_user('a0000000-0000-0000-0000-000000000005');
  perform t.ok(t.n(format('select 1 from storage.objects where bucket_id = ''verification-docs'' and name = %L', doc_path)) = 1, 'admin can still read submitted verification evidence');
  perform t.reset();
  perform t.as_user('a0000000-0000-0000-0000-000000000005');
  perform public.review_professional(p2, 'more_info_required', 'Please upload a clearer license photo.');
  perform t.reset();
  perform t.ok((select verification_status from public.professional_profiles where id = p2) = 'more_info_required', 'admin can request more information');
  perform t.as_anon();
  perform t.ok(t.n('select 1 from public.professional_directory') = 1, 'professional awaiting info stays out of the directory');
  perform t.reset();
  perform t.as_user('a0000000-0000-0000-0000-000000000004');
  perform t.fails(format($q$select public.save_verification_document_draft(%L, 'historical.pdf')$q$, doc_path), 'historical submitted path cannot be re-registered after review', 'P0001');
  perform public.submit_for_verification();
  perform t.ok((select verification_status from public.professional_profiles where id = p2) = 'pending_review', 'professional can resubmit after feedback');
  perform t.reset();
end $$;

-- 9 · Hiring requests: creation and visibility ------------------------------------------------------------------------
do $$ declare p1 uuid; p2 uuid; rid uuid; begin
  select id into p1 from public.professional_profiles where user_id = 'a0000000-0000-0000-0000-000000000003';
  select id into p2 from public.professional_profiles where user_id = 'a0000000-0000-0000-0000-000000000004';
  perform t.as_user('a0000000-0000-0000-0000-000000000001');
  insert into public.service_requests (customer_id, professional_id, title, description, location, contact_name, contact_phone)
    values ('a0000000-0000-0000-0000-000000000001', p1, 'Soil test and design', 'Need a structural design for a two storey house.', 'Kathmandu', 'Customer A', '9800000001') returning id into rid;
  perform t.ok((select status from public.service_requests where id = rid) = 'pending', 'new request starts as pending');
  perform t.fails(format($q$insert into public.service_requests (customer_id, professional_id, title, description, location, contact_name, contact_phone)
    values ('a0000000-0000-0000-0000-000000000001', %L, 'Wiring job', 'Rewire the ground floor please.', 'Lalitpur', 'Customer A', '9800000001')$q$, p2), 'cannot request an unverified professional', '42501');
  perform t.fails(format($q$insert into public.service_requests (customer_id, professional_id, title, description, location, contact_name, contact_phone, status)
    values ('a0000000-0000-0000-0000-000000000001', %L, 'Fake accepted', 'Trying to start as accepted.', 'Kathmandu', 'Customer A', '9800000001', 'accepted')$q$, p1), 'cannot create a request already accepted', '42501');
  perform t.fails(format($q$insert into public.service_requests (customer_id, professional_id, title, description, location, contact_name, contact_phone)
    values ('a0000000-0000-0000-0000-000000000002', %L, 'Impersonation', 'Pretending to be customer B here.', 'Kathmandu', 'B', '9800000002')$q$, p1), 'cannot create a request as another customer', '42501');
  perform t.fails($q$insert into public.service_requests (customer_id, title, description, location, contact_name, contact_phone) values ('a0000000-0000-0000-0000-000000000001','x','short','K','N','123')$q$, 'validation constraints reject bad data', '23514');
  insert into public.service_requests (customer_id, title, description, location, contact_name, contact_phone)
    values ('a0000000-0000-0000-0000-000000000001', 'Open request', 'Need a mason for a boundary wall, any available.', 'Bhaktapur', 'Customer A', '9800000001');
  perform t.ok(t.n('select 1 from public.service_requests where professional_id is null') = 1, 'customer can send an open request (no specific professional)');
  perform t.reset();
  perform t.as_user('a0000000-0000-0000-0000-000000000005');
  perform t.ok(t.n('select 1 from public.service_requests where professional_id is null') = 1, 'admin can see open requests');
  perform t.reset();

  perform t.as_user('a0000000-0000-0000-0000-000000000003');
  perform t.ok(t.n('select 1 from public.service_requests') = 1, 'professional sees requests sent to them');
  perform t.ok(t.n('select 1 from public.notifications where type = ''request_new''') = 1, 'professional notified of new request');
  perform t.reset();
  perform t.as_user('a0000000-0000-0000-0000-000000000004'); perform t.ok(t.n('select 1 from public.service_requests') = 0, 'other professional cannot see the request'); perform t.reset();
  perform t.as_user('a0000000-0000-0000-0000-000000000002');  perform t.ok(t.n('select 1 from public.service_requests') = 0, 'other customer cannot see the request'); perform t.reset();
  perform t.as_anon();    perform t.fails('select * from public.service_requests', 'anonymous cannot read requests', '42501'); perform t.reset();
  perform t.as_user('a0000000-0000-0000-0000-000000000001');
  perform t.ok(t.n('select 1 from public.request_status_history') = 2, 'customer can read history of their own requests');
  perform t.fails($q$update public.service_requests set status = 'accepted'$q$, 'customer cannot update status directly', '42501');
  perform t.fails('delete from public.service_requests', 'customer cannot delete requests', '42501');
  perform t.reset();
  perform t.as_user('a0000000-0000-0000-0000-000000000002'); perform t.ok(t.n('select 1 from public.request_status_history') = 0, 'other customer cannot read history'); perform t.reset();
end $$;

-- 10 · Status workflow ------------------------------------------------------------------------------------------
do $$ declare p1 uuid; rid uuid; rid2 uuid; begin
  select id into p1 from public.professional_profiles where user_id = 'a0000000-0000-0000-0000-000000000003';
  select id into rid from public.service_requests order by created_at limit 1;
  perform t.as_user('a0000000-0000-0000-0000-000000000001');
  perform t.fails(format($q$select public.update_request_status(%L, 'accepted')$q$, rid), 'customer cannot accept their own request', 'P0001');
  perform t.reset();
  perform t.as_user('a0000000-0000-0000-0000-000000000002');
  perform t.fails(format($q$select public.update_request_status(%L, 'cancelled')$q$, rid), 'unrelated customer cannot cancel it', 'P0002');
  perform t.reset();
  perform t.as_user('a0000000-0000-0000-0000-000000000004');
  perform t.fails(format($q$select public.update_request_status(%L, 'accepted')$q$, rid), 'unrelated professional cannot accept it', 'P0002');
  perform t.reset();
  perform t.as_user('a0000000-0000-0000-0000-000000000003');
  perform t.fails(format($q$select public.update_request_status(%L, 'more_info_required')$q$, rid), 'asking for info requires a message', 'P0001');
  perform public.update_request_status(rid, 'more_info_required', 'What is the plot size?');
  perform t.reset();
  perform t.as_user('a0000000-0000-0000-0000-000000000001');
  perform t.fails(format($q$select public.update_request_status(%L, 'pending')$q$, rid), 'customer reply requires a message', 'P0001');
  perform public.update_request_status(rid, 'pending', 'Plot is 4 aana.');
  perform t.reset();
  perform t.as_user('a0000000-0000-0000-0000-000000000003');
  perform public.update_request_status(rid, 'accepted', 'Happy to help.');
  perform t.fails(format($q$select public.update_request_status(%L, 'pending')$q$, rid), 'professional cannot move accepted back to pending', 'P0001');
  perform t.reset();
  perform t.as_user('a0000000-0000-0000-0000-000000000001');
  perform t.ok((select status from public.service_requests where id = rid) = 'accepted', 'customer sees the accepted status');
  perform t.ok(t.n('select 1 from public.notifications where type = ''request_accepted''') = 1, 'customer notified of acceptance');
  perform t.reset();
  perform t.as_user('a0000000-0000-0000-0000-000000000003');
  perform public.update_request_status(rid, 'completed');
  perform t.fails(format($q$select public.update_request_status(%L, 'declined')$q$, rid), 'completed requests are final', 'P0001');
  perform t.reset();
  perform t.ok((select count(*) from public.request_status_history where request_id = rid) = 5, 'every transition is recorded in history (created, info, reply, accepted, completed)');

  -- second request: customer cancels, professional cannot revive it
  perform t.as_user('a0000000-0000-0000-0000-000000000001');
  insert into public.service_requests (customer_id, professional_id, title, description, location, contact_name, contact_phone)
    values ('a0000000-0000-0000-0000-000000000001', p1, 'Second job', 'Boundary wall inspection required.', 'Kathmandu', 'Customer A', '9800000001') returning id into rid2;
  perform public.update_request_status(rid2, 'cancelled', 'Plans changed');
  perform t.reset();
  perform t.as_user('a0000000-0000-0000-0000-000000000003');
  perform t.fails(format($q$select public.update_request_status(%L, 'accepted')$q$, rid2), 'professional cannot accept a cancelled request', 'P0001');
  perform t.ok(t.n('select 1 from public.notifications where type = ''request_cancelled''') = 1, 'professional notified of cancellation');
  perform t.reset();
end $$;

-- 11 · Saved professionals ------------------------------------------------------------------------------------------
do $$ declare p1 uuid; p2 uuid; begin
  select id into p1 from public.professional_profiles where user_id = 'a0000000-0000-0000-0000-000000000003';
  select id into p2 from public.professional_profiles where user_id = 'a0000000-0000-0000-0000-000000000004';
  perform t.as_user('a0000000-0000-0000-0000-000000000001');
  insert into public.saved_professionals (user_id, professional_id) values ('a0000000-0000-0000-0000-000000000001', p1);
  perform t.fails(format($q$insert into public.saved_professionals (user_id, professional_id) values ('a0000000-0000-0000-0000-000000000001', %L)$q$, p2), 'cannot save an unverified professional', '42501');
  perform t.fails(format($q$insert into public.saved_professionals (user_id, professional_id) values ('a0000000-0000-0000-0000-000000000002', %L)$q$, p1), 'cannot save on behalf of another user', '42501');
  perform t.ok(t.n('select 1 from public.saved_professionals') = 1, 'user sees own saved professionals');
  perform t.reset();
  perform t.as_user('a0000000-0000-0000-0000-000000000002'); perform t.ok(t.n('select 1 from public.saved_professionals') = 0, 'other users cannot see saved professionals'); perform t.reset();
end $$;

-- 12 · Notifications ------------------------------------------------------------------------------------------
do $$ declare n int; begin
  perform t.as_user('a0000000-0000-0000-0000-000000000003');
  perform t.ok(t.n('select 1 from public.notifications') = (select count(*) from public.notifications where user_id = 'a0000000-0000-0000-0000-000000000003'), 'user sees only own notifications');
  update public.notifications set read_at = now() where read_at is null; get diagnostics n = row_count;
  perform t.ok(n > 0, 'user can mark own notifications read');
  perform t.fails($q$update public.notifications set title = 'edited'$q$, 'user cannot edit notification content', '42501');
  perform t.fails($q$insert into public.notifications (user_id, type, title) values ('a0000000-0000-0000-0000-000000000001','x','spoof')$q$, 'user cannot create notifications', '42501');
  perform t.reset();
  perform t.as_user('a0000000-0000-0000-0000-000000000001');
  perform t.fails($q$select public.notify('a0000000-0000-0000-0000-000000000001','x','spoof',null,null)$q$, 'notify() is not callable by clients', '42501');
  perform t.fails($q$select public.handle_new_user()$q$, 'handle_new_user() is not callable by clients', '42501');
  perform t.reset();
  perform t.as_anon();
  perform t.fails($q$select public.become_professional()$q$, 'anonymous cannot call become_professional', '42501');
  perform t.fails($q$select public.update_request_status(gen_random_uuid(), 'accepted')$q$, 'anonymous cannot call update_request_status', '42501');
  perform t.reset();
end $$;

-- 13 · Storage ------------------------------------------------------------------------------------------
do $$ declare n int; begin
  perform t.as_user('a0000000-0000-0000-0000-000000000003');
  insert into storage.objects (bucket_id, name) values ('portfolio', 'a0000000-0000-0000-0000-000000000003/house.jpg');
  insert into storage.objects (bucket_id, name) values ('verification-docs', 'a0000000-0000-0000-0000-000000000003/id.pdf');
  perform t.fails($q$insert into storage.objects (bucket_id, name) values ('portfolio', 'a0000000-0000-0000-0000-000000000004/stolen.jpg')$q$, 'cannot upload into another user''s folder', '42501');
  perform t.fails($q$insert into storage.objects (bucket_id, name) values ('verification-docs', 'a0000000-0000-0000-0000-000000000004/x.pdf')$q$, 'cannot upload verification docs into another folder', '42501');
  perform t.ok(t.n($q$select 1 from storage.objects where bucket_id = 'verification-docs'$q$) = 1, 'owner can read own verification document');
  perform t.reset();
  perform t.as_user('a0000000-0000-0000-0000-000000000004'); perform t.ok(t.n($q$select 1 from storage.objects where bucket_id = 'verification-docs'$q$) = 0, 'other users cannot read verification documents'); perform t.reset();
  perform t.as_user('a0000000-0000-0000-0000-000000000001');  perform t.ok(t.n($q$select 1 from storage.objects where bucket_id = 'verification-docs'$q$) = 0, 'customers cannot read verification documents'); 
  delete from storage.objects where name like '%id.pdf'; get diagnostics n = row_count;
  perform t.ok(n = 0, 'cannot delete someone else''s files');
  perform t.reset();
  perform t.as_anon();    perform t.ok(t.n($q$select 1 from storage.objects where bucket_id = 'verification-docs'$q$) = 0, 'anonymous cannot read verification documents'); perform t.reset();
  perform t.as_user('a0000000-0000-0000-0000-000000000005'); perform t.ok(t.n($q$select 1 from storage.objects where bucket_id = 'verification-docs'$q$) = 1, 'admin can read verification documents'); perform t.reset();
  perform t.ok((select public from storage.buckets where id = 'verification-docs') = false, 'verification-docs bucket is private');
end $$;

\echo ALL RLS TESTS COMPLETED
