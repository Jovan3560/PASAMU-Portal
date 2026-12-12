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
  role text not null check (role in ('student', 'lecturer', 'admin', 'sports_manager')),
  full_name text not null,
  email text not null,
  track text not null check (track in ('Urban and Regional Planning', 'Geospatial Information Science', 'Disaster Management')),
  admission_number text,
  year_of_study text check (year_of_study in ('1st Year', '2nd Year', '3rd Year', '4th Year')),
  staff_pf_number text,
  academic_title text,
  created_at timestamptz not null default now()
);

-- 2. Studio Projects (WIP Stages + Final Showcase + Author ID + Attachments)
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  student_name text not null,
  admission_number text,
  author_id uuid references public.profiles(id) on delete set null,
  track text not null check (track in ('Urban and Regional Planning', 'Geospatial Information Science', 'Disaster Management')),
  year_of_study text not null check (year_of_study in ('1st Year', '2nd Year', '3rd Year', '4th Year')),
  course_code text not null,
  stage text not null default 'Final Showcase' check (stage in ('Concept', 'Work-in-Progress', 'Jury Ready', 'Final Showcase')),
  tags text[] not null default '{}',
  description text not null,
  image_url text,
  file_url text,
  file_name text,
  file_type text,
  file_size text,
  exhibition_winner boolean not null default false,
  status text not null default 'Pending' check (status in ('Approved', 'Pending', 'Rejected')),
  approval_status text not null default 'pending' check (approval_status in ('pending', 'approved', 'rejected')),
  studio_term text,
  created_at timestamptz not null default now()
);

alter table public.projects add column if not exists file_url text;
alter table public.projects add column if not exists file_name text;
alter table public.projects add column if not exists file_type text;
alter table public.projects add column if not exists file_size text;
alter table public.projects add column if not exists approval_status text not null default 'approved';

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
  file_url text,
  file_name text,
  file_type text,
  file_size text,
  approval_status text not null default 'approved' check (approval_status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

alter table public.lecturer_updates add column if not exists file_url text;
alter table public.lecturer_updates add column if not exists file_name text;
alter table public.lecturer_updates add column if not exists file_type text;
alter table public.lecturer_updates add column if not exists file_size text;
alter table public.lecturer_updates add column if not exists approval_status text not null default 'approved';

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
  track text check (track in ('Urban and Regional Planning', 'Geospatial Information Science', 'Disaster Management')),
  course_code text not null,
  description text,
  file_url text not null,
  file_name text,
  file_type text,
  file_format text default 'PDF',
  file_size text,
  academic_year text,
  author_id uuid references public.profiles(id) on delete set null,
  submitted_by text,
  approval_status text not null default 'approved' check (approval_status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

alter table public.resources add column if not exists file_name text;
alter table public.resources add column if not exists file_type text;
alter table public.resources add column if not exists author_id uuid references public.profiles(id) on delete set null;
alter table public.resources add column if not exists submitted_by text;
alter table public.resources add column if not exists approval_status text not null default 'approved';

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
  track text not null check (track in ('Urban and Regional Planning', 'Geospatial Information Science', 'Disaster Management')),
  year_of_study text not null check (year_of_study in ('1st Year', '2nd Year', '3rd Year', '4th Year')),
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
  student_email text not null,
  track text not null check (track in ('Urban and Regional Planning', 'Geospatial Information Science', 'Disaster Management')),
  year_of_study text not null check (year_of_study in ('1st Year', '2nd Year', '3rd Year', '4th Year')),
  pasamu_id text not null unique,
  membership_action text not null default 'New Registration' check (membership_action in ('New Registration', 'Semester Renewal')),
  fee_amount_kes integer not null default 300 check (fee_amount_kes in (50, 300)),
  payment_reference text,
  payment_confirmed boolean not null default true,
  payment_status text not null default 'Paid',
  created_at timestamptz not null default now()
);

alter table public.members add column if not exists membership_action text not null default 'New Registration';
alter table public.members add column if not exists fee_amount_kes integer not null default 300;
alter table public.members add column if not exists payment_reference text;
alter table public.members add column if not exists payment_confirmed boolean not null default true;
alter table public.members add column if not exists payment_status text not null default 'Paid';

-- 6. Postgraduate, Jobs, Internships & Industrial Attachments
create table if not exists public.postgraduate_opportunities (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  opportunity_type text not null check (opportunity_type in ('Jobs', 'Internships', 'Industrial Attachments', 'Postgraduate Fellowships')),
  organization text not null,
  location text not null,
  track text not null check (track in ('Urban and Regional Planning', 'Geospatial Information Science', 'Disaster Management')),
  deadline date not null,
  eligibility text not null,
  description text,
  apply_url text,
  contact_email text,
  file_url text,
  file_name text,
  file_type text,
  file_size text,
  status text not null default 'Open' check (status in ('Open', 'Closed')),
  approval_status text not null default 'approved' check (approval_status in ('pending', 'approved', 'rejected')),
  posted_by text,
  author_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.postgraduate_opportunities add column if not exists file_url text;
alter table public.postgraduate_opportunities add column if not exists file_name text;
alter table public.postgraduate_opportunities add column if not exists file_type text;
alter table public.postgraduate_opportunities add column if not exists file_size text;
alter table public.postgraduate_opportunities add column if not exists approval_status text not null default 'approved';

-- 7. SPA Football Club (SPA FC Match Results, Fixtures & Squad Progress)
create table if not exists public.spa_football_club (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('Match Results', 'Upcoming Fixtures', 'Squad & Training')),
  title text not null,
  competition text not null,
  match_date date not null,
  kickoff_time text,
  venue text not null,
  score_for integer,
  score_against integer,
  outcome text check (outcome in ('W', 'D', 'L')),
  league_position text,
  highlights text not null,
  posted_by text,
  author_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 8. SPA FC Technical Bench & Captaincy
create table if not exists public.spa_fc_technical_bench (
  id uuid primary key default gen_random_uuid(),
  display_order integer not null unique,
  role_title text not null,
  holder_name text not null,
  track text not null check (track in ('Urban and Regional Planning', 'Geospatial Information Science', 'Disaster Management')),
  year_of_study text not null check (year_of_study in ('1st Year', '2nd Year', '3rd Year', '4th Year')),
  role_note text not null,
  updated_at timestamptz not null default now()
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
alter table public.postgraduate_opportunities enable row level security;
alter table public.spa_football_club enable row level security;
alter table public.spa_fc_technical_bench enable row level security;

create policy "Public read profiles" on public.profiles for select using (true);
create policy "Users insert own profile" on public.profiles for insert with check (auth.uid() = id);
create policy "Users update own profile" on public.profiles for update using (auth.uid() = id);

create policy "Read approved, own, or staff projects" on public.projects for select
  using (
    approval_status = 'approved'
    or status = 'Approved'
    or auth.uid() = author_id
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('lecturer', 'admin'))
  );
create policy "Insert project" on public.projects for insert
  with check (
    approval_status = 'pending'
    or status = 'Pending'
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('lecturer', 'admin'))
  );
create policy "Lecturers or admins approve or reject projects" on public.projects for update
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('lecturer', 'admin')));

create policy "Read approved, own, or staff lecturer updates" on public.lecturer_updates for select
  using (
    approval_status = 'approved'
    or auth.uid() = author_id
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('lecturer', 'admin'))
  );
create policy "Submit lecturer updates or pending posts" on public.lecturer_updates for insert
  with check (
    approval_status = 'pending'
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('lecturer', 'admin'))
  );
create policy "Lecturers or admins update lecturer updates" on public.lecturer_updates for update
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('lecturer', 'admin')));

create policy "Public read studio discussions" on public.studio_discussions for select using (true);
create policy "Authenticated users post discussions" on public.studio_discussions for insert
  with check (auth.uid() = author_id);

create policy "Read approved, own, or staff resources" on public.resources for select
  using (
    approval_status = 'approved'
    or auth.uid() = author_id
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('lecturer', 'admin'))
  );
create policy "Submit resources" on public.resources for insert
  with check (
    approval_status = 'pending'
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('lecturer', 'admin'))
  );
create policy "Lecturers or admins approve resources" on public.resources for update
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('lecturer', 'admin')));

create policy "Public read events" on public.events for select using (true);
create policy "Public read leadership" on public.leadership for select using (true);
create policy "Public register member" on public.members for insert with check (true);
create policy "Public update member renewal" on public.members for update using (true);
create policy "Public read members" on public.members for select using (true);
create policy "Read approved, own, or staff postgraduate opportunities" on public.postgraduate_opportunities for select
  using (
    approval_status = 'approved'
    or auth.uid() = author_id
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('lecturer', 'admin'))
  );
create policy "Submit postgraduate opportunities" on public.postgraduate_opportunities for insert
  with check (
    approval_status = 'pending'
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('lecturer', 'admin'))
  );
create policy "Lecturers or admins update opportunities" on public.postgraduate_opportunities for update
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('lecturer', 'admin')));

-- Storage Bucket & Policies for PASAMU Document & Photo Uploads
insert into storage.buckets (id, name, public)
values ('pasamu-uploads', 'pasamu-uploads', true)
on conflict (id) do nothing;

create policy "Public read pasamu-uploads" on storage.objects for select
  using (bucket_id = 'pasamu-uploads');
create policy "Public or authenticated upload to pasamu-uploads" on storage.objects for insert
  with check (bucket_id = 'pasamu-uploads');
create policy "Staff manage pasamu-uploads" on storage.objects for update
  using (
    bucket_id = 'pasamu-uploads'
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('lecturer', 'admin'))
  );
create policy "Staff delete pasamu-uploads" on storage.objects for delete
  using (
    bucket_id = 'pasamu-uploads'
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('lecturer', 'admin'))
  );
create policy "Public read spa_football_club" on public.spa_football_club for select using (true);
create policy "Authorized staff post spa_football_club" on public.spa_football_club for insert
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('lecturer', 'admin', 'sports_manager')));
create policy "Authorized staff update spa_football_club" on public.spa_football_club for update
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('lecturer', 'admin', 'sports_manager')));
create policy "Public read spa_fc_technical_bench" on public.spa_fc_technical_bench for select using (true);
create policy "Authorized staff insert spa_fc_technical_bench" on public.spa_fc_technical_bench for insert
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('lecturer', 'admin', 'sports_manager')));
create policy "Authorized staff update spa_fc_technical_bench" on public.spa_fc_technical_bench for update
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('lecturer', 'admin', 'sports_manager')));

-- Enable Realtime for studio_discussions
alter publication supabase_realtime add table public.studio_discussions;

-- Seed all 10 official PASAMU Executive Council posts (idempotent)
insert into public.leadership (full_name, role, track, year_of_study, photo_url, email, linkedin_url, bio, display_order)
select v.full_name, v.role, v.track, v.year_of_study, v.photo_url, v.email, v.linkedin_url, v.bio, v.display_order
from (
  values
    ('David Otieno Nyambok', 'Chairperson', 'Urban and Regional Planning', '4th Year', null, 'chairperson@pasamu.maseno.ac.ke', 'https://www.linkedin.com', 'Leads executive council governance, external partnerships with the Kenya Institute of Planners (KIP), County Physical Planning offices, and the annual Maseno Spatial Exhibition.', 1),
    ('Beatrice Moraa Onsongo', 'Vice Chairperson', 'Geospatial Information Science', '4th Year', null, 'vicechair@pasamu.maseno.ac.ke', 'https://www.linkedin.com', 'Coordinates interdisciplinary studio pairings across Planning, GIS, and Disaster Management cohorts and oversees academic committee liaison.', 2),
    ('Samuel Kipkoech Langat', 'Secretary General', 'Urban and Regional Planning', '4th Year', null, 'secretary@pasamu.maseno.ac.ke', 'https://www.linkedin.com', 'Oversees the PASAMU digital membership registry, council assembly minutes, and official correspondence with faculty and partner institutions.', 3),
    ('Grace Muthoni Githinji', 'Treasurer', 'Disaster Management', '3rd Year', null, 'treasurer@pasamu.maseno.ac.ke', 'https://www.linkedin.com', 'Directs association budgeting, field excursion disbursements, safety kit procurement, and transparent student chapter financial reporting.', 4),
    ('Collins Wanyonyi Simiyu', 'Organising Secretary', 'Geospatial Information Science', '3rd Year', null, 'organising@pasamu.maseno.ac.ke', 'https://www.linkedin.com', 'Coordinates field trips, GIS clinics, studio jury logistics, and inter-university planning symposia at Maseno University.', 5),
    ('Brian Kiprop Cheruiyot', 'Sports Manager', 'Disaster Management', '3rd Year', null, 'sports@pasamu.maseno.ac.ke', 'https://www.linkedin.com', 'Leads PASAMU inter-school tournaments, weekend wellness activities, and student team logistics across Maseno campus leagues.', 6),
    ('Faith Nekesa Wanjala', 'Disaster Management Chapter Rep', 'Disaster Management', '4th Year', null, 'disaster.rep@pasamu.maseno.ac.ke', 'https://www.linkedin.com', 'Represents Disaster Management students on curriculum workshops, humanitarian simulation drills, and flood resilience field studios.', 7),
    ('Amina Hassan Mohamed', 'Geospatial Science Chapter Rep', 'Geospatial Information Science', '4th Year', null, 'gis.rep@pasamu.maseno.ac.ke', 'https://www.linkedin.com', 'Represents Geospatial Information Science cohorts, curating QGIS/PostGIS clinics and open Lake Victoria spatial datasets.', 8),
    ('Kelvin Mwangi Njoroge', 'Urban and Regional Planning Chapter Rep', 'Urban and Regional Planning', '4th Year', null, 'planning.rep@pasamu.maseno.ac.ke', 'https://www.linkedin.com', 'Represents Urban and Regional Planning cohorts across county spatial planning studios, PLUPA seminars, and peer crit pin-ups.', 9),
    ('Mercy Akinyi Odhiambo', 'Media Manager', 'Geospatial Information Science', '3rd Year', null, 'media@pasamu.maseno.ac.ke', 'https://www.linkedin.com', 'Directs PASAMU digital storytelling, exhibition photography, cartographic publication highlights, and official social channels.', 10)
) as v(full_name, role, track, year_of_study, photo_url, email, linkedin_url, bio, display_order)
where not exists (
  select 1 from public.leadership l where l.role = v.role
);

-- Seed sample Postgraduate & Career Opportunities (idempotent)
insert into public.postgraduate_opportunities (title, opportunity_type, organization, location, track, deadline, eligibility, description, apply_url, contact_email, status, posted_by)
select v.title, v.opportunity_type, v.organization, v.location, v.track, v.deadline::date, v.eligibility, v.description, v.apply_url, v.contact_email, v.status, v.posted_by
from (
  values
    ('County Physical Planner Internship', 'Internships', 'Kisumu County Directorate of Physical Planning & Urban Development', 'Kisumu City, Kenya', 'Urban and Regional Planning', '2027-01-22', 'Final-year (4th Year) Urban and Regional Planning students or recent 2026 graduates; familiarity with PLUPA (2019), zoning bylaws, and CAD/QGIS site plan preparation.', 'Six-month structured internship supporting ward-level local physical development plans, development control inspections, and Lakefront Special Economic Zone spatial briefs.', 'https://kisumu.go.ke/', 'planning.internship@kisumu.go.ke', 'Open', 'Dr. Tobias Omondi Onyango'),
    ('GIS Analyst Industrial Attachment', 'Industrial Attachments', 'Regional Centre for Mapping of Resources for Development (RCMRD)', 'Kasarani, Nairobi (Hybrid Fieldwork)', 'Geospatial Information Science', '2027-01-31', 'Continuing 3rd Year and 4th Year Geospatial Information Science undergraduates with coursework in Remote Sensing, PostGIS, and QGIS cartographic workflows.', '12-week industrial attachment working on Sentinel-2 land cover classification, county flood susceptibility layers, and Web-GIS spatial data infrastructures across East Africa.', 'https://www.rcmrd.org/', 'attachments@rcmrd.org', 'Open', 'Prof. Grace Wambui Kariuki'),
    ('Disaster Risk Reduction Graduate Trainee', 'Jobs', 'Kenya Red Cross Society — Western & Lake Basin Region', 'Kisumu & Kakamega Counties', 'Disaster Management', '2027-02-14', 'Bachelor degree in Disaster Management or Environmental Planning; experience with participatory vulnerability & capacity assessments (PVCA), KoboToolbox, and Sphere standards.', 'Full-time entry-level graduate trainee supporting anticipatory flood action protocols, county emergency operations centre coordination, and Nyando Basin early warning drills.', 'https://www.redcross.or.ke/', 'careers.western@redcross.or.ke', 'Open', 'Dr. Peter Njuguna Mwangi'),
    ('MSc Spatial Climate Resilience & GeoAI Fellowship', 'Postgraduate Fellowships', 'Maseno University Spatial Lab & African Centre for Technology Studies (ACTS)', 'Maseno / Nairobi, Kenya', 'Geospatial Information Science', '2027-02-28', 'Upper Second-Class Honours (or higher) graduates in Urban and Regional Planning, GIS, or Disaster Management proposing applied research on Lake Victoria Basin climate adaptation.', 'Partial tuition and fieldwork stipend supporting MSc thesis research integrating drone photogrammetry, hydrological risk zoning, and county spatial planning policy.', null, 'spatiallab.fellowships@maseno.ac.ke', 'Open', 'Prof. Grace Wambui Kariuki')
) as v(title, opportunity_type, organization, location, track, deadline, eligibility, description, apply_url, contact_email, status, posted_by)
where not exists (
  select 1 from public.postgraduate_opportunities o where o.title = v.title
);

-- Seed sample SPA Football Club (SPA FC) entries (idempotent)
insert into public.spa_football_club (category, title, competition, match_date, kickoff_time, venue, score_for, score_against, outcome, league_position, highlights, posted_by)
select v.category, v.title, v.competition, v.match_date::date, v.kickoff_time, v.venue, v.score_for, v.score_against, v.outcome, v.league_position, v.highlights, v.posted_by
from (
  values
    ('Match Results', 'SPA FC vs. School of Computing & Informatics FC', 'Maseno Inter-School VC Trophy', '2026-12-06', '16:00 EAT', 'Maseno University Main Pitch', 3, 1, 'W', '2nd · VC Trophy Group A (10 pts)', 'Clinical second-half brace from Kevin Omondi (URP 3rd Year) and a curled 78th-minute free kick by Brian Kiprop sealed all three points in front of the PASAMU student stand.', 'Brian Kiprop Cheruiyot · Sports Manager'),
    ('Match Results', 'SPA FC vs. School of Agriculture & Food Security', 'Maseno Inter-School VC Trophy', '2026-11-29', '15:30 EAT', 'Maseno University Main Pitch', 2, 0, 'W', '2nd · VC Trophy Group A (10 pts)', 'Back-to-back clean sheet anchored by captain David Nyambok and goalkeeper Samuel Langat. Compact 4-3-3 midfield press shut down counter-attacks across both halves.', 'Brian Kiprop Cheruiyot · Sports Manager'),
    ('Upcoming Fixtures', 'SPA FC vs. School of Business & Economics FC', 'Maseno Inter-School VC Trophy — Quarterfinal Qualifier', '2026-12-19', '16:00 EAT', 'Maseno University Main Pitch', null::integer, null::integer, null::text, '2nd · VC Trophy Group A (10 pts)', 'Decisive Group A clash for top seed heading into the VC Trophy knockouts. Squad members to assemble at the pavilion by 14:45 EAT in full deep-blue & lime home kit.', 'Brian Kiprop Cheruiyot · Sports Manager'),
    ('Squad & Training', 'First-Year Trials & Pre-Quarterfinal Tactical Conditioning', 'SPA FC Squad Operations', '2026-12-16', '17:00 EAT', 'Maseno Lower Practice Pitch (Behind Spatial Studios)', null::integer, null::integer, null::text, null::text, 'Open trials for 1st Year Planning, GIS, and Disaster Management players seeking mid-season registration, followed by set-piece shape drills and fitness testing.', 'Brian Kiprop Cheruiyot · Sports Manager')
) as v(category, title, competition, match_date, kickoff_time, venue, score_for, score_against, outcome, league_position, highlights, posted_by)
where not exists (
  select 1 from public.spa_football_club s where s.title = v.title and s.match_date = v.match_date::date
);

-- Seed SPA FC Technical Bench & Captaincy (idempotent)
insert into public.spa_fc_technical_bench (display_order, role_title, holder_name, track, year_of_study, role_note)
select v.display_order, v.role_title, v.holder_name, v.track, v.year_of_study, v.role_note
from (
  values
    (1, 'Coach (Head Coach)', 'Collins Ochieng'' Owino', 'Urban and Regional Planning', '4th Year', 'Tactical Matchday Setup & Set-Pieces · 0712 408 219'),
    (2, 'Assistant Coach', 'Emmanuel Kipkorir Tanui', 'Geospatial Information Science', '3rd Year', 'Conditioning, Press & Midfield Drills · 0724 891 340'),
    (3, 'Manager (Team Manager)', 'Brian Kiprop Cheruiyot', 'Disaster Management', '3rd Year', 'League Registration & Kit Logistics · sports@pasamu.maseno.ac.ke'),
    (4, 'Assistant Manager', 'Mercy Wanjiru Mwangi', 'Urban and Regional Planning', '2nd Year', 'First-Aid, Hydration & Match Operations · 0719 605 112'),
    (5, 'Overall Captain', 'David Otieno Nyambok', 'Urban and Regional Planning', '4th Year', 'Jersey #4 · On-Pitch Leadership & Defensive Anchor')
) as v(display_order, role_title, holder_name, track, year_of_study, role_note)
where not exists (
  select 1 from public.spa_fc_technical_bench b where b.display_order = v.display_order
);
`;
