-- Theeka Phase 2 · Migration 4/4 · Searchable text columns for the public directory
-- Adds skills_text and locations_text at the END of the view (required by CREATE OR REPLACE VIEW)
-- so the frontend can search by name, profession, skill or area with a single ilike filter.
-- Existing grants on the view are preserved.

create or replace view public.professional_directory as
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
  pp.created_at,
  coalesce((select string_agg(s.skill, ' ' order by s.skill) from public.professional_skills s where s.professional_id = pp.id), '') as skills_text,
  coalesce((select string_agg(l.district || ' ' || coalesce(l.area, ''), ' ' order by l.district) from public.professional_locations l where l.professional_id = pp.id), '') as locations_text
from public.professional_profiles pp
join public.profiles p on p.id = pp.user_id
left join public.professional_categories pc on pc.id = pp.category_id
where pp.verification_status = 'verified';
