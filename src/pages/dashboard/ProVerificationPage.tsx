import { VerificationBadge } from '@/components/common/StatusBadge'
import { Button } from '@/components/ui/Button'
import { ErrorState, Notice, Spinner } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/PageHeader'
import { useMyProfessional } from '@/hooks/useMyProfessional'
import { formatDate } from '@/lib/format'
import { ROUTES } from '@/routes/paths'

export default function ProVerificationPage() {
  const { data, loading, error, reload } = useMyProfessional()
  if (loading) return <Spinner />
  if (error) return <ErrorState message={error} onRetry={reload} />
  if (!data) return <ErrorState message="No professional profile found for this account." />
  const { profile, submissions } = data
  const canSubmit = ['draft', 'rejected', 'more_info_required'].includes(profile.verification_status)

  return (
    <div>
      <PageHeader title="Verification" size="md" description="Only profiles reviewed and approved by the Theeka team appear in the public directory." />
      <div className="mt-8 max-w-2xl space-y-8">
        <Notice title="Verification is in pilot">Theeka's review process is still being set up. Nobody is shown as verified until a Theeka administrator approves their profile.</Notice>
        <section className="rounded-3xl border border-graphite bg-charcoal p-6">
          <h2 className="text-xs font-medium uppercase tracking-[0.12em] text-silver">Current status</h2>
          <div className="mt-4"><VerificationBadge status={profile.verification_status} /></div>
          {profile.submitted_at && <p className="mt-4 text-sm text-silver">Last submitted {formatDate(profile.submitted_at)}.</p>}
          {profile.reviewed_at && <p className="mt-1 text-sm text-silver">Last decision {formatDate(profile.reviewed_at)}.</p>}
          {profile.review_feedback && <div className="mt-5 rounded-2xl border border-white p-4"><p className="text-xs uppercase tracking-[0.12em] text-silver">Reviewer feedback</p><p className="mt-2 whitespace-pre-line text-sm text-white">{profile.review_feedback}</p></div>}
          {canSubmit && <Button to={`${ROUTES.professional.profile}?step=5`} className="mt-6">{profile.verification_status === 'draft' ? 'Review and submit' : 'Fix and resubmit'}</Button>}
        </section>
        <section>
          <h2 className="text-xs font-medium uppercase tracking-[0.12em] text-silver">Submission history</h2>
          {submissions.length === 0 ? <p className="mt-4 text-sm text-silver">You have not submitted yet.</p> : (
            <ul className="mt-4 divide-y divide-graphite rounded-2xl border border-graphite">
              {submissions.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                  <span className="text-silver">Submitted {formatDate(s.submitted_at)}{s.document_paths.length > 0 ? ` · ${s.document_paths.length} document(s)` : ''}</span>
                  <VerificationBadge status={s.status} />
                </li>
              ))}
            </ul>
          )}
        </section>
        <Button variant="ghost" onClick={reload}>Refresh status</Button>
      </div>
    </div>
  )
}
