export type AppRole = 'customer' | 'professional' | 'admin'
export type VerificationStatus = 'draft' | 'pending_review' | 'verified' | 'rejected' | 'more_info_required'
export type RequestStatus = 'pending' | 'accepted' | 'declined' | 'more_info_required' | 'cancelled' | 'completed'
export type Availability = 'available' | 'busy' | 'unavailable'
export type ContactPreference = 'platform' | 'phone' | 'email'

export interface Category {
  id: string
  slug: string
  name: string
}

export interface AccountProfile {
  id: string
  full_name: string
  phone: string | null
  avatar_path: string | null
}

/** A row of the public `professional_directory` view (verified professionals only). */
export interface DirectoryProfessional {
  id: string
  full_name: string
  avatar_path: string | null
  title: string | null
  category_id: string | null
  category_slug: string | null
  category_name: string | null
  bio: string | null
  service_description: string | null
  years_experience: number | null
  languages: string[]
  availability: Availability
  skills: string[]
  locations: { district: string; area: string | null }[]
  created_at: string
}

/** The signed-in professional's own profile row (includes verification fields). */
export interface ProfessionalProfile {
  id: string
  user_id: string
  category_id: string | null
  title: string | null
  bio: string | null
  service_description: string | null
  years_experience: number | null
  languages: string[]
  availability: Availability
  contact_preference: ContactPreference
  verification_status: VerificationStatus
  review_feedback: string | null
  submitted_at: string | null
  reviewed_at: string | null
  created_at: string
}

export interface Skill { id: string; professional_id: string; skill: string }
export interface ServiceLocation { id: string; professional_id: string; district: string; area: string | null }
export interface AvailabilitySlot { id: string; professional_id: string; day_of_week: number; start_time: string; end_time: string }
export interface PortfolioItem { id: string; professional_id: string; title: string; description: string | null; image_path: string; sort_order: number }

export interface VerificationSubmission {
  id: string
  professional_id: string
  status: VerificationStatus
  document_paths: string[]
  feedback: string | null
  submitted_at: string
  decided_at: string | null
}

export interface ServiceRequest {
  id: string
  customer_id: string
  professional_id: string | null
  category_id: string | null
  title: string
  description: string
  location: string
  preferred_date: string | null
  contact_name: string
  contact_phone: string
  contact_email: string | null
  additional_requirements: string | null
  status: RequestStatus
  created_at: string
  updated_at: string
}

export interface RequestHistoryItem {
  id: string
  request_id: string
  from_status: RequestStatus | null
  to_status: RequestStatus
  changed_by: string | null
  message: string | null
  created_at: string
}

export interface AppNotification {
  id: string
  type: string
  title: string
  body: string | null
  link: string | null
  read_at: string | null
  created_at: string
}
