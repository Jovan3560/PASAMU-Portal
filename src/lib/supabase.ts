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

export const SUPABASE_SCHEMA_SQL = `-- PASAMU Portal Supabase Schema
-- Run in Supabase SQL Editor to provision all 5 tables

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  student_name text not null,
  admission_number text,
  track text not null check (track in ('Architecture', 'Urban & Regional Planning')),
  year_of_study text not null check (year_of_study in ('1st Year', '2nd Year', '3rd Year', '4th Year', '5th Year')),
  course_code text not null,
  tags text[] not null default '{}',
  description text not null,
  image_url text,
  exhibition_winner boolean not null default false,
  status text not null default 'Pending' check (status in ('Approved', 'Pending', 'Rejected')),
  studio_term text,
  created_at timestamptz not null default now()
);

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

-- Enable Row Level Security with public read / controlled insert policies
alter table public.projects enable row level security;
alter table public.resources enable row level security;
alter table public.events enable row level security;
alter table public.leadership enable row level security;
alter table public.members enable row level security;

create policy "Public read approved projects" on public.projects for select using (status = 'Approved');
create policy "Public submit pending project" on public.projects for insert with check (status = 'Pending');
create policy "Public read resources" on public.resources for select using (true);
create policy "Public read events" on public.events for select using (true);
create policy "Public read leadership" on public.leadership for select using (true);
create policy "Public register member" on public.members for insert with check (student_email ilike '%@student.maseno.ac.ke');
create policy "Public read members" on public.members for select using (true);
`;
