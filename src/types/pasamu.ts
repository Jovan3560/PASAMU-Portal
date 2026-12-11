export type Track = 'Architecture' | 'Urban & Regional Planning';

export type YearOfStudy =
  | '1st Year'
  | '2nd Year'
  | '3rd Year'
  | '4th Year'
  | '5th Year';

export type ProjectStatus = 'Approved' | 'Pending' | 'Rejected';

export interface StudioProject {
  id: string;
  title: string;
  student_name: string;
  admission_number?: string | null;
  track: Track;
  year_of_study: YearOfStudy;
  course_code: string;
  tags: string[] | string;
  description: string;
  image_url?: string | null;
  exhibition_winner: boolean;
  status: ProjectStatus;
  studio_term?: string | null;
  created_at?: string;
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
  course_code: string;
  description?: string | null;
  file_url: string;
  file_format?: string | null;
  file_size?: string | null;
  academic_year?: string | null;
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

export interface DigitalMember {
  id?: string;
  full_name: string;
  admission_number: string;
  student_email: string;
  track: Track;
  year_of_study: YearOfStudy;
  pasamu_id: string;
  created_at?: string;
}

export type PortalView = 'studio' | 'vault' | 'events' | 'leadership';
