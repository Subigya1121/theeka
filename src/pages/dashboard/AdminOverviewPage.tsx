import { Link } from 'react-router-dom'
import { ErrorState, Notice, Spinner } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/PageHeader'
import { REQUEST_STATUS_LABELS, VERIFICATION_LABELS } from '@/data/constants'
import { useAsync } from '@/hooks/useAsync'
import { loadAdminStats } from '@/services/admin'
import { ROUTES } from '@/routes/paths'
import type { RequestStatus, VerificationStatus } from '@/types'

function StatGrid({ title, items }: { title: string; items: { label: string; value: number }[] }) {
  return (
    <section>
      <h2 className="text-xs font-medium uppercase tracking-[0.12em] text-silver">{title}</h2>
      <dl className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-3">
        {items.map((s) => (
          <div key={s.label} className="rounded-3xl border border-graphite bg-charcoal p-5">
            <dt className="text-xs text-silver">{s.label}</dt>
            <dd className="display mt-3 text-[clamp(2rem,5vw,3rem)]">{s.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export default function AdminOverviewPage() {
  const { data, loading, error, reload } = useAsync(loadAdminStats, 'admin-stats')
  if (loading) return <Spinner />
  if (error) return <ErrorState message={error} onRetry={reload} />
  const s = data!
  return (
    <div>
      <PageHeader title="Admin overview" size="md" description="Live counts from the database." />
      <div className="mt-8 space-y-10">
        {s.professionalsByStatus.pending_review > 0 && (
          <Notice title={`${s.professionalsByStatus.pending_review} profile(s) waiting for review`}>
            <Link to={ROUTES.admin.verification} className="text-white underline underline-offset-4">Open the verification queue</Link>
          </Notice>
        )}
        <StatGrid title="Accounts" items={[{ label: 'Registered accounts', value: s.accounts }]} />
        <StatGrid title="Professionals by status" items={(Object.keys(VERIFICATION_LABELS) as VerificationStatus[]).map((k) => ({ label: VERIFICATION_LABELS[k], value: s.professionalsByStatus[k] }))} />
        <StatGrid title="Service requests by status" items={(Object.keys(REQUEST_STATUS_LABELS) as RequestStatus[]).map((k) => ({ label: REQUEST_STATUS_LABELS[k], value: s.requestsByStatus[k] }))} />
      </div>
    </div>
  )
}
