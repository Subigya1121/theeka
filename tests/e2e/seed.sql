-- TEST DATA for the local e2e harness only. Never run against a real project.
-- Deterministic ids so the browser tests can refer to them.
insert into auth.users (id, email, raw_user_meta_data) values
  ('c0000000-0000-0000-0000-00000000000c', 'sita@e2e.test', '{"full_name":"Sita Customer"}'),
  ('b0000000-0000-0000-0000-000000000001', 'anil@e2e.test', '{"full_name":"Anil Engineer"}'),
  ('b0000000-0000-0000-0000-000000000003', 'bimala@e2e.test', '{"full_name":"Bimala Electrician"}'),
  ('b0000000-0000-0000-0000-000000000002', 'chandra@e2e.test', '{"full_name":"Chandra Pending"}'),
  ('b0000000-0000-0000-0000-000000000004', 'dev@e2e.test', '{"full_name":"Dev Draft"}'),
  ('a0000000-0000-0000-0000-00000000000a', 'admin@e2e.test', '{"full_name":"Ada Admin"}');
update public.profiles set phone = '9800000001' where id = 'c0000000-0000-0000-0000-00000000000c';

insert into public.user_roles (user_id, role) values
  ('b0000000-0000-0000-0000-000000000001', 'professional'), ('b0000000-0000-0000-0000-000000000003', 'professional'),
  ('b0000000-0000-0000-0000-000000000002', 'professional'), ('b0000000-0000-0000-0000-000000000004', 'professional'),
  ('a0000000-0000-0000-0000-00000000000a', 'admin');

insert into public.professional_profiles (id, user_id, category_id, title, bio, years_experience, languages, availability, verification_status, submitted_at)
select 'd0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', c.id, 'Residential Civil Engineer',
  'Structural design and site supervision for homes and small commercial buildings across the valley.', 8, array['Nepali','English'], 'available', 'verified', now()
from public.professional_categories c where c.slug = 'civil-engineers';
insert into public.professional_profiles (id, user_id, category_id, title, bio, years_experience, languages, availability, verification_status, submitted_at)
select 'd0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000003', c.id, 'Licensed Electrician',
  'House wiring, earthing and safety inspections for new builds and renovations.', 3, array['Nepali'], 'busy', 'verified', now()
from public.professional_categories c where c.slug = 'electricians';
insert into public.professional_profiles (id, user_id, category_id, title, bio, years_experience, languages, availability, verification_status, submitted_at)
select 'd0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', c.id, 'Finish Carpenter',
  'Custom doors, windows and built-in furniture made to order with seasoned timber.', 6, array['Nepali'], 'available', 'pending_review', now()
from public.professional_categories c where c.slug = 'carpenters';
insert into public.professional_profiles (id, user_id) values ('d0000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000004');

insert into public.professional_skills (professional_id, skill) values
  ('d0000000-0000-0000-0000-000000000001', 'Structural design'), ('d0000000-0000-0000-0000-000000000001', 'Site supervision'),
  ('d0000000-0000-0000-0000-000000000003', 'House wiring'), ('d0000000-0000-0000-0000-000000000002', 'Joinery');
insert into public.professional_locations (professional_id, district, area) values
  ('d0000000-0000-0000-0000-000000000001', 'Kathmandu', 'Baneshwor'), ('d0000000-0000-0000-0000-000000000003', 'Lalitpur', null),
  ('d0000000-0000-0000-0000-000000000002', 'Bhaktapur', null);
insert into public.professional_availability (professional_id, day_of_week, start_time, end_time) values
  ('d0000000-0000-0000-0000-000000000001', 1, '09:00', '17:00');
insert into public.verification_submissions (professional_id, status) values ('d0000000-0000-0000-0000-000000000002', 'pending_review');

-- 13 extra verified masons so pagination (12 per page) can be exercised: 15 verified in total.
do $$
declare i int; uid uuid; pid uuid;
begin
  for i in 1..13 loop
    uid := gen_random_uuid(); pid := gen_random_uuid();
    insert into auth.users (id, email, raw_user_meta_data) values (uid, format('mason%s@e2e.test', i), jsonb_build_object('full_name', format('Mason %s', lpad(i::text, 2, '0'))));
    insert into public.user_roles (user_id, role) values (uid, 'professional');
    insert into public.professional_profiles (id, user_id, category_id, title, bio, years_experience, verification_status)
    select pid, uid, c.id, 'Stone Mason', 'Stone and brick masonry for walls and foundations, with years of site experience.', i % 12, 'verified'
    from public.professional_categories c where c.slug = 'masons';
    insert into public.professional_locations (professional_id, district) values (pid, 'Chitwan');
  end loop;
end $$;
