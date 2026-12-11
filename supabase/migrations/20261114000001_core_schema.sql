-- Theeka Phase 2 · Migration 1/3 · Core schema
-- Run order: 1 core_schema -> 2 security -> 3 storage -> seed.sql
-- Creates tables, constraints, indexes and triggers. Access control lives in migration 2.

-- ---------- Enumerations ----------
create type public.app_role as enum ('customer', 'professional', 'admin');
create type public.verification_status as enum ('draft', 'pending_review', 'verified', 'rejected', 'more_info_required');
create type public.request_status as enum ('pending', 'accepted', 'declined', 'more_info_required', 'cancelled', 'completed');
create type public.availability_status as enum ('available', 'busy', 'unavailable');

-- ---------- Shared trigger functions ----------
create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- Caps rows per professional on child tables (abuse protection). Usage: execute function enforce_row_limit('30')
create function public.enforce_row_limit() returns trigger
language plpgsql set search_path = '' as $$
declare
  lim int := tg_argv[0]::int;
  cnt int;
begin
  execute format('select count(*) from %I.%I where professional_id = $1', tg_table_schema, tg_table_name)
    into cnt using new.professional_id;
  if cnt >= lim then
    raise exception 'Limit of % rows reached for %', lim, tg_table_name using errcode = '54000';
  end if;
  return new;
end $$;

-- ---------- Accounts ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  phone text check (phone is null or char_length(phone) between 7 and 20),
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One row per (user, role): an account can hold several roles. Never writable by clients.
create table public.user_roles (
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.app_role not null,
  granted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

-- ---------- Professional marketplace ----------
create table public.professional_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  sort_order int not null default 0,
  is_active boolean not null default true
);

create table public.professional_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  category_id uuid references public.professional_categories (id),
  title text check (title is null or char_length(title) between 3 and 100),
  bio text check (bio is null or char_length(bio) <= 2000),
  service_description text check (service_description is null or char_length(service_description) <= 2000),
  years_experience smallint check (years_experience is null or years_experience between 0 and 60),
  languages text[] not null default '{}' check (cardinality(languages) <= 10),
  availability public.availability_status not null default 'available',
  contact_preference text not null default 'platform' check (contact_preference in ('platform', 'phone', 'email')),
  -- Verification fields: clients can never write these (see column grants in migration 2).
  verification_status public.verification_status not null default 'draft',
  review_feedback text,
  submitted_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index professional_profiles_category_idx on public.professional_profiles (category_id);
create index professional_profiles_status_idx on public.professional_profiles (verification_status);
create index professional_profiles_languages_idx on public.professional_profiles using gin (languages);

create table public.professional_skills (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references public.professional_profiles (id) on delete cascade,
  skill text not null check (char_length(skill) between 2 and 60),
  created_at timestamptz not null default now(),
  unique (professional_id, skill)
);
create index professional_skills_skill_idx on public.professional_skills (lower(skill));

create table public.professional_locations (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references public.professional_profiles (id) on delete cascade,
  district text not null check (char_length(district) between 2 and 60),
  area text check (area is null or char_length(area) between 2 and 80),
  created_at timestamptz not null default now()
);
create unique index professional_locations_unique_idx
  on public.professional_locations (professional_id, lower(district), lower(coalesce(area, '')));
create index professional_locations_district_idx on public.professional_locations (lower(district));

-- Weekly availability windows (0 = Sunday ... 6 = Saturday)
create table public.professional_availability (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references public.professional_profiles (id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  start_time time not null,
  end_time time not null,
  check (end_time > start_time),
  unique (professional_id, day_of_week, start_time)
);

create table public.professional_portfolio (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references public.professional_profiles (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 120),
  description text check (description is null or char_length(description) <= 1000),
  image_path text not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index professional_portfolio_pro_idx on public.professional_portfolio (professional_id, sort_order);

-- ---------- Verification ----------
create table public.verification_submissions (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references public.professional_profiles (id) on delete cascade,
  status public.verification_status not null default 'pending_review',
  document_paths text[] not null default '{}' check (cardinality(document_paths) <= 5),
  feedback text,
  submitted_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users (id) on delete set null
);
create index verification_submissions_pro_idx on public.verification_submissions (professional_id, submitted_at desc);
create index verification_submissions_status_idx on public.verification_submissions (status);

-- Admin-only reviewer notes (kept separate so professionals can see `feedback` but never these).
create table public.verification_internal_notes (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references public.professional_profiles (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  note text not null check (char_length(note) between 1 and 2000),
  created_at timestamptz not null default now()
);

-- ---------- Hiring requests ----------
create table public.service_requests (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users (id) on delete cascade,
  professional_id uuid references public.professional_profiles (id) on delete set null,
  category_id uuid references public.professional_categories (id),
  title text not null check (char_length(title) between 3 and 120),
  description text not null check (char_length(description) between 10 and 4000),
  location text not null check (char_length(location) between 2 and 160),
  preferred_date date,
  contact_name text not null check (char_length(contact_name) between 2 and 120),
  contact_phone text not null check (char_length(contact_phone) between 7 and 20),
  contact_email text check (contact_email is null or contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  additional_requirements text check (additional_requirements is null or char_length(additional_requirements) <= 2000),
  status public.request_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index service_requests_customer_idx on public.service_requests (customer_id, created_at desc);
create index service_requests_professional_idx on public.service_requests (professional_id, status, created_at desc);
create index service_requests_status_idx on public.service_requests (status);

create table public.request_status_history (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.service_requests (id) on delete cascade,
  from_status public.request_status,
  to_status public.request_status not null,
  changed_by uuid references auth.users (id) on delete set null,
  message text check (message is null or char_length(message) <= 1000),
  created_at timestamptz not null default now()
);
create index request_status_history_request_idx on public.request_status_history (request_id, created_at);

create table public.saved_professionals (
  user_id uuid not null references auth.users (id) on delete cascade,
  professional_id uuid not null references public.professional_profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, professional_id)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

-- ---------- Triggers ----------
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger professional_profiles_updated_at before update on public.professional_profiles
  for each row execute function public.set_updated_at();
create trigger service_requests_updated_at before update on public.service_requests
  for each row execute function public.set_updated_at();

create trigger professional_skills_limit before insert on public.professional_skills
  for each row execute function public.enforce_row_limit('30');
create trigger professional_locations_limit before insert on public.professional_locations
  for each row execute function public.enforce_row_limit('20');
create trigger professional_availability_limit before insert on public.professional_availability
  for each row execute function public.enforce_row_limit('21');
create trigger professional_portfolio_limit before insert on public.professional_portfolio
  for each row execute function public.enforce_row_limit('24');
