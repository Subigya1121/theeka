import { Link } from 'react-router-dom'
import { VerificationBadge } from '@/components/common/StatusBadge'
import { Button } from '@/components/ui/Button'
import { ErrorState, Spinner } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/PageHeader'
import { useAuth } from '@/context/AuthContext'
import { useAsync } from '@/hooks/useAsync'
import { useMyProfessional } from '@/hooks/useMyProfessional'
import { computeCompletion, percentComplete } from '@/lib/completion'
import { listIncomingRequests } from '@/services/requests'
import { ROUTES } from '@/routes/paths'

export default function ProOverviewPage() {
  const { profile } = useAuth()
  const mineState = useMyProfessional()
  const proId = mineState.data?.profile.id ?? ''
  const reqs = useAsync(() => (proId ? listIncomingRequests(proId) : Promise.resolve([])), proId)

  if (mineState.loading || (proId && reqs.loading)) return <Spinner />
  if (mineState.error) return <ErrorState message={mineState.error} onRetry={mineState.reload} />
  if (reqs.error) return <ErrorState message={reqs.error} onRetry={reqs.reload} />
  const mine = mineState.data
  if (!mine) return <ErrorState message="No professional profile found for this account." />

  const items = computeCompletion(profile, mine)
  const percent = percentComplete(items)
  const todo = items.filter((i) => !i.done)
  const requests = reqs.data ?? []
  const count = (...s: string[]) => requests.filter((r) => s.includes(r.status)).length
  const status = mine.profile.verification_status

  return (
    <div>
      <PageHeader title="Professional overview" size="md" description="Your profile status and incoming work." actions={<Button to={ROUTES.professional.profile}>Edit profile</Button>} />

      <div className="mt-8 grid gap-5 lg:grid-cols-2">
        <section aria-labelledby="completion" className="rounded-3xl border border-graphite bg-charcoal p-6">
          <h2 id="completion" className="text-xs font-medium uppercase tracking-[0.12em] text-silver">Profile completion</h2>
          <p className="display mt-4 text-[clamp(2.5rem,6vw,4rem)]">{percent}%</p>
          <div className="mt-4 h-1 rounded-full bg-graphite"><div className="h-1 rounded-full bg-white" style={{ width: `${percent}%` }} /></div>
          {todo.length > 0 ? (
            <ul className="mt-5 space-y-2 text-sm text-silver">{todo.slice(0, 4).map((i) => <li key={i.key}>○ <Link to={`${ROUTES.professional.profile}?step=${i.step}`} className="underline underline-offset-4 hover:text-white">{i.label}</Link></li>)}</ul>
          ) : <p className="mt-5 text-sm text-silver">Everything is filled in.</p>}
        </section>

        <section aria-labelledby="verification" className="rounded-3xl border border-graphite bg-charcoal p-6">
          <h2 id="verification" className="text-xs font-medium uppercase tracking-[0.12em] text-silver">Verification</h2>
          <div className="mt-4"><VerificationBadge status={status} /></div>
          <p className="mt-4 text-sm text-silver">
            {status === 'verified' && 'Your profile is public in the directory.'}
            {status === 'pending_review' && 'The Theeka team is reviewing your profile.'}
            {status === 'draft' && 'Your profile is private. Finish it, then submit it for review.'}
            {status === 'rejected' && 'Your profile was not approved. Read the feedback, make changes and resubmit.'}
            {status === 'more_info_required' && 'The reviewer needs more information. Read the feedback and resubmit.'}
          </p>
          <Link to={ROUTES.professional.verification} className="mt-5 inline-block text-sm text-white underline underline-offset-4">View verification details</Link>
        </section>
      </div>

      <h2 className="mt-12 text-xs font-medium uppercase tracking-[0.12em] text-silver">Service requests</h2>
      <dl className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: 'Awaiting your reply', value: count('pending', 'more_info_required') },
          { label: 'Accepted', value: count('accepted') },
          { label: 'Declined', value: count('declined') },
          { label: 'Completed', value: count('completed') },
        ].map((s) => (
          <div key={s.label} className="rounded-3xl border border-graphite bg-charcoal p-5">
            <dt className="text-xs text-silver">{s.label}</dt>
            <dd className="display mt-3 text-[clamp(2rem,5vw,3rem)]">{s.value}</dd>
          </div>
        ))}
      </dl>
      <Link to={ROUTES.professional.requests} className="mt-4 inline-block text-sm text-white underline underline-offset-4">Open service requests</Link>
    </div>
  )
}
