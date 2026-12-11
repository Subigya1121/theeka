import type { Availability, RequestStatus, VerificationStatus } from '@/types'

export const PHONE_HINT = 'e.g. 9812345678 or +977 9812345678'

export const LANGUAGES = ['Nepali', 'English', 'Hindi', 'Maithili', 'Bhojpuri', 'Newari', 'Tamang', 'Gurung', 'Limbu', 'Tharu']

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export const AVAILABILITY_LABELS: Record<Availability, string> = {
  available: 'Available for new work',
  busy: 'Busy — limited availability',
  unavailable: 'Not taking new work',
}

export const VERIFICATION_LABELS: Record<VerificationStatus, string> = {
  draft: 'Draft',
  pending_review: 'Pending review',
  verified: 'Verified',
  rejected: 'Not approved',
  more_info_required: 'More information required',
}

export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  pending: 'Pending',
  accepted: 'Accepted',
  declined: 'Declined',
  more_info_required: 'More information required',
  cancelled: 'Cancelled',
  completed: 'Completed',
}

export const EXPERIENCE_FILTERS = [
  { value: '0', label: 'Any experience' },
  { value: '1', label: '1+ years' },
  { value: '3', label: '3+ years' },
  { value: '5', label: '5+ years' },
  { value: '10', label: '10+ years' },
]

export const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'experience', label: 'Most experienced' },
  { value: 'name', label: 'Name A–Z' },
] as const
