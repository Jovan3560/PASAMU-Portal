import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

function isValidHttpUrl(value: string): boolean {
  if (!value || value.includes('your-project-ref')) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const isSupabaseConfigured =
  isValidHttpUrl(supabaseUrl) &&
  supabaseAnonKey.length > 10 &&
  !supabaseAnonKey.includes('your-supabase-anon-key');

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

export const SUPABASE_SCHEMA_SQL = `-- PASAMU Portal Supabase Schema (Dual-Role Auth, Studio Critique & Updates)
-- Run in Supabase SQL Editor to provision all tables

-- 1. User Profiles (Students & Lecturers linked to auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('student', 'lecturer')),
  full_name text not null,
  email text not null,
  track text not null check (track in ('Architecture', 'Urban & Regional Planning')),
  admission_number text,
  year_of_study text check (year_of_study in ('1st Year', '2nd Year', '3rd Year', '4th Year', '5th Year')),
  staff_pf_number text,
  academic_title text,
  created_at timestamptz not null default now()
);

-- 2. Studio Projects (WIP Stages + Final Showcase + Author ID)
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  student_name text not null,
  admission_number text,
  author_id uuid references public.profiles(id) on delete set null,
  track text not null check (track in ('Architecture', 'Urban & Regional Planning')),
  year_of_study text not null check (year_of_study in ('1st Year', '2nd Year', '3rd Year', '4th Year', '5th Year')),
  course_code text not null,
  stage text not null default 'Final Showcase' check (stage in ('Concept', 'Work-in-Progress', 'Jury Ready', 'Final Showcase')),
  tags text[] not null default '{}',
  description text not null,
  image_url text,
  exhibition_winner boolean not null default false,
  status text not null default 'Pending' check (status in ('Approved', 'Pending', 'Rejected')),
  studio_term text,
  created_at timestamptz not null default now()
);

-- 3. Lecturer Studio & Research Updates
create table if not exists public.lecturer_updates (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references public.profiles(id) on delete set null,
  lecturer_name text not null,
  academic_title text,
  title text not null,
  category text not null,
  course_code text not null,
  track text,
  content text not null,
  created_at timestamptz not null default now()
);

-- 4. Studio Critique & Discussion Thread (Projects + Lecturer Updates)
create table if not exists public.studio_discussions (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('project', 'update')),
  target_id uuid not null,
  author_id uuid references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

-- 5. Resource Vault, Events, Leadership & Digital Membership
create table if not exists public.resources (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null check (category in ('Legislation', 'CIDP', 'GIS_Data', 'Past_Paper', 'Studio_Brief', 'Tutorial')),
  course_code text not null,
  description text,
  file_url text not null,
  file_format text default 'PDF',
  file_size text,
  academic_year text,
  created_at timestamptz not null default now()
);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null,
  event_or_deadline_date date not null,
  location text not null,
  description text not null,
  packing_list text[] default '{}',
  action_type text default 'RSVP',
  application_url text,
  capacity_note text,
  created_at timestamptz not null default now()
);

create table if not exists public.leadership (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  role text not null,
  track text not null check (track in ('Architecture', 'Urban & Regional Planning')),
  year_of_study text not null check (year_of_study in ('1st Year', '2nd Year', '3rd Year', '4th Year', '5th Year')),
  photo_url text,
  email text,
  linkedin_url text,
  bio text,
  display_order integer not null default 1
);

create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  admission_number text not null,
  student_email text not null check (student_email ilike '%@student.maseno.ac.ke'),
  track text not null check (track in ('Architecture', 'Urban & Regional Planning')),
  year_of_study text not null check (year_of_study in ('1st Year', '2nd Year', '3rd Year', '4th Year', '5th Year')),
  pasamu_id text not null unique,
  created_at timestamptz not null default now()
);

-- Row Level Security Policies
alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.lecturer_updates enable row level security;
alter table public.studio_discussions enable row level security;
alter table public.resources enable row level security;
alter table public.events enable row level security;
alter table public.leadership enable row level security;
alter table public.members enable row level security;

create policy "Public read profiles" on public.profiles for select using (true);
create policy "Users insert own profile" on public.profiles for insert with check (auth.uid() = id);
create policy "Users update own profile" on public.profiles for update using (auth.uid() = id);

create policy "Read approved or lecturer view all projects" on public.projects for select
  using (status = 'Approved' or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'lecturer'));
create policy "Insert pending project" on public.projects for insert with check (status = 'Pending');
create policy "Lecturers approve or reject projects" on public.projects for update
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'lecturer'));

create policy "Public read lecturer updates" on public.lecturer_updates for select using (true);
create policy "Lecturers post updates" on public.lecturer_updates for insert
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'lecturer'));

create policy "Public read studio discussions" on public.studio_discussions for select using (true);
create policy "Authenticated users post discussions" on public.studio_discussions for insert
  with check (auth.uid() = author_id);

create policy "Public read resources" on public.resources for select using (true);
create policy "Public read events" on public.events for select using (true);
create policy "Public read leadership" on public.leadership for select using (true);
create policy "Public register member" on public.members for insert with check (student_email ilike '%@student.maseno.ac.ke');
create policy "Public read members" on public.members for select using (true);

-- Enable Realtime for studio_discussions
alter publication supabase_realtime add table public.studio_discussions;
`;
