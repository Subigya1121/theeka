import { REQUEST_STATUS_LABELS, VERIFICATION_LABELS } from '@/data/constants'
import { cn } from '@/lib/cn'
import type { RequestStatus, VerificationStatus } from '@/types'

const base = 'inline-flex items-center rounded-full border px-2.5 py-1 text-[0.6875rem] font-medium uppercase tracking-[0.12em]'

/** Filled = a positive final state; outline = in progress; dim dashed = closed negatively. */
export function VerificationBadge({ status }: { status: VerificationStatus }) {
  const filled = status === 'verified'
  const dim = status === 'rejected'
  return (
    <span className={cn(base, filled ? 'border-white bg-white text-void' : dim ? 'border-dashed border-ash text-silver' : 'border-ash text-silver')}>
      {VERIFICATION_LABELS[status]}
    </span>
  )
}

export function RequestStatusBadge({ status }: { status: RequestStatus }) {
  const filled = status === 'accepted' || status === 'completed'
  const dim = status === 'declined' || status === 'cancelled'
  return (
    <span className={cn(base, filled ? 'border-white bg-white text-void' : dim ? 'border-dashed border-ash text-silver' : 'border-ash text-silver')}>
      {REQUEST_STATUS_LABELS[status]}
    </span>
  )
}
