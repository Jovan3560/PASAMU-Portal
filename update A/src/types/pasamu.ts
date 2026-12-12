export const ACADEMIC_TRACKS = [
  'Urban and Regional Planning',
  'Geospatial Information Science',
  'Disaster Management',
] as const;

export type Track = (typeof ACADEMIC_TRACKS)[number];

export function normalizeTrack(track?: string | null): Track {
  if (
    track === 'Geospatial Information Science' ||
    track === 'Geospatial Information Systems'
  ) {
    return 'Geospatial Information Science';
  }
  if (track === 'Disaster Management') {
    return 'Disaster Management';
  }
  return 'Urban and Regional Planning';
}

export type YearOfStudy =
  | '1st Year'
  | '2nd Year'
  | '3rd Year'
  | '4th Year';

export type ProjectStatus = 'Approved' | 'Pending' | 'Rejected';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export function normalizeApprovalStatus(
  approvalStatus?: string | null,
  legacyStatus?: string | null
): ApprovalStatus {
  const raw = (approvalStatus ?? legacyStatus ?? '').trim().toLowerCase();
  if (raw === 'pending') return 'pending';
  if (raw === 'rejected') return 'rejected';
  return 'approved';
}

export type ProjectStage =
  | 'Concept'
  | 'Work-in-Progress'
  | 'Jury Ready'
  | 'Final Showcase';

export type UserRole = 'student' | 'lecturer' | 'admin' | 'sports_manager';

export interface UserProfile {
  id: string;
  role: UserRole;
  full_name: string;
  email: string;
  track: Track;
  admission_number?: string | null;
  year_of_study?: YearOfStudy | null;
  staff_pf_number?: string | null;
  academic_title?: string | null;
  created_at?: string;
}

export interface StudioProject {
  id: string;
  title: string;
  student_name: string;
  admission_number?: string | null;
  author_id?: string | null;
  track: Track;
  year_of_study: YearOfStudy;
  course_code: string;
  stage?: ProjectStage;
  tags: string[] | string;
  description: string;
  image_url?: string | null;
  file_url?: string | null;
  file_name?: string | null;
  file_type?: string | null;
  file_size?: string | null;
  exhibition_winner: boolean;
  status: ProjectStatus;
  approval_status?: ApprovalStatus;
  studio_term?: string | null;
  created_at?: string;
}

export type UpdateCategory =
  | 'Departmental Research'
  | 'Studio Critique Milestone'
  | 'Field Studio Announcement';

export interface LecturerUpdate {
  id: string;
  author_id?: string | null;
  lecturer_name: string;
  academic_title?: string | null;
  title: string;
  category: UpdateCategory | string;
  course_code: string;
  track?: Track | string | null;
  content: string;
  file_url?: string | null;
  file_name?: string | null;
  file_type?: string | null;
  file_size?: string | null;
  approval_status?: ApprovalStatus;
  created_at: string;
  profiles?: Pick<UserProfile, 'full_name' | 'role' | 'academic_title' | 'track'> | null;
}

export type DiscussionTargetType = 'project' | 'update';

export interface StudioDiscussion {
  id: string;
  target_type: DiscussionTargetType;
  target_id: string;
  author_id?: string | null;
  body: string;
  created_at: string;
  author_name?: string;
  author_role?: UserRole;
  author_title?: string | null;
  author_year?: YearOfStudy | null;
  profiles?: Pick<
    UserProfile,
    'full_name' | 'role' | 'academic_title' | 'track' | 'year_of_study'
  > | null;
}

export type ResourceCategory =
  | 'Legislation'
  | 'CIDP'
  | 'GIS_Data'
  | 'Past_Paper'
  | 'Studio_Brief'
  | 'Tutorial';

export interface AcademicResource {
  id: string;
  title: string;
  category: ResourceCategory;
  track?: Track | string | null;
  course_code: string;
  description?: string | null;
  file_url: string;
  file_name?: string | null;
  file_type?: string | null;
  file_format?: string | null;
  file_size?: string | null;
  academic_year?: string | null;
  author_id?: string | null;
  submitted_by?: string | null;
  approval_status?: ApprovalStatus;
  created_at?: string;
}

export type EventCategory =
  | 'Field Trip'
  | 'Workshop'
  | 'Exhibition & Crit'
  | 'Career & Attachment'
  | 'Competition';

export interface PasamuEvent {
  id: string;
  title: string;
  category: EventCategory | string;
  event_or_deadline_date: string; // YYYY-MM-DD
  location: string;
  description: string;
  packing_list?: string[] | string | null;
  action_type?: 'RSVP' | 'Apply' | string;
  application_url?: string | null;
  capacity_note?: string | null;
  created_at?: string;
}

export const OPPORTUNITY_TYPES = [
  'Jobs',
  'Internships',
  'Industrial Attachments',
  'Postgraduate Fellowships',
] as const;

export type OpportunityType = (typeof OPPORTUNITY_TYPES)[number];

export type OpportunityStatus = 'Open' | 'Closed';

export interface PostgraduateOpportunity {
  id: string;
  title: string;
  opportunity_type: OpportunityType | string;
  organization: string;
  location: string;
  track: Track | string;
  deadline: string; // YYYY-MM-DD
  eligibility: string;
  description?: string | null;
  apply_url?: string | null;
  contact_email?: string | null;
  file_url?: string | null;
  file_name?: string | null;
  file_type?: string | null;
  file_size?: string | null;
  status: OpportunityStatus | string;
  approval_status?: ApprovalStatus;
  posted_by?: string | null;
  author_id?: string | null;
  created_at?: string;
}

export interface LeadershipMember {
  id: string;
  full_name: string;
  role: string;
  track: Track;
  year_of_study: YearOfStudy;
  photo_url?: string | null;
  email?: string | null;
  linkedin_url?: string | null;
  bio?: string | null;
  display_order: number;
}

export type MembershipAction = 'New Registration' | 'Semester Renewal';

export interface DigitalMember {
  id?: string;
  full_name: string;
  admission_number: string;
  student_email: string;
  track: Track;
  year_of_study: YearOfStudy;
  pasamu_id: string;
  membership_action?: MembershipAction;
  fee_amount_kes?: number;
  payment_reference?: string | null;
  payment_confirmed?: boolean;
  payment_status?: string;
  created_at?: string;
}

export const SPA_FC_CATEGORIES = [
  'Match Results',
  'Upcoming Fixtures',
  'Squad & Training',
] as const;

export type SpaFcCategory = (typeof SPA_FC_CATEGORIES)[number];

export type MatchOutcome = 'W' | 'D' | 'L';

export interface SpaFcEntry {
  id: string;
  category: SpaFcCategory | string;
  title: string;
  competition: string;
  match_date: string; // YYYY-MM-DD
  kickoff_time?: string | null;
  venue: string;
  score_for?: number | null;
  score_against?: number | null;
  outcome?: MatchOutcome | string | null;
  league_position?: string | null;
  highlights: string;
  posted_by?: string | null;
  author_id?: string | null;
  created_at?: string;
}

export interface SpaFcBenchMember {
  id: string;
  display_order: number;
  role_title: string;
  holder_name: string;
  track: Track;
  year_of_study: YearOfStudy;
  role_note: string;
  updated_at?: string;
}

export type PortalView =
  | 'studio'
  | 'updates'
  | 'vault'
  | 'events'
  | 'leadership'
  | 'opportunities'
  | 'sports';
