import { Link } from 'react-router-dom'
import { RequestStatusBadge } from '@/components/common/StatusBadge'
import { Button } from '@/components/ui/Button'
import { EmptyState, ErrorState, Spinner } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/PageHeader'
import { useAuth } from '@/context/AuthContext'
import { useAsync } from '@/hooks/useAsync'
import { formatDate } from '@/lib/format'
import { listMyRequests } from '@/services/requests'
import { listSavedIds } from '@/services/saved'
import { ROUTES } from '@/routes/paths'

export default function CustomerOverviewPage() {
  const { user, profile } = useAuth()
  const userId = user!.id
  const { data, loading, error, reload } = useAsync(async () => {
    const [requests, saved] = await Promise.all([listMyRequests(userId), listSavedIds(userId)])
    return { requests, saved: saved.length }
  }, userId)

  const stats = data && [
    { label: 'Total requests', value: data.requests.length },
    { label: 'Waiting for response', value: data.requests.filter((r) => r.status === 'pending' || r.status === 'more_info_required').length },
    { label: 'Accepted', value: data.requests.filter((r) => r.status === 'accepted').length },
    { label: 'Saved professionals', value: data.saved },
  ]

  return (
    <div>
      <PageHeader title={`Hello${profile?.full_name ? `, ${profile.full_name.split(' ')[0]}` : ''}`} size="md" description="Your requests and saved professionals at a glance."
        actions={<Button to={ROUTES.requestService}>New request</Button>} />
      <div className="mt-8">
        {loading ? <Spinner /> : error ? <ErrorState message={error} onRetry={reload} /> : (
          <>
            <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {stats!.map((s) => (
                <div key={s.label} className="rounded-3xl border border-graphite bg-charcoal p-5">
                  <dt className="text-xs text-silver">{s.label}</dt>
                  <dd className="display mt-3 text-[clamp(2rem,5vw,3rem)]">{s.value}</dd>
                </div>
              ))}
            </dl>
            <h2 className="mt-12 text-xs font-medium uppercase tracking-[0.12em] text-silver">Recent requests</h2>
            <div className="mt-4">
              {data!.requests.length === 0 ? (
                <EmptyState title="No requests yet" description="Find a professional and send your first request." action={<Button to={ROUTES.professionals} variant="outline">Find professionals</Button>} />
              ) : (
                <ul className="divide-y divide-graphite rounded-3xl border border-graphite">
                  {data!.requests.slice(0, 5).map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-5">
                      <div><p className="text-sm font-medium text-white">{r.title}</p><p className="mt-1 text-xs text-silver">{formatDate(r.created_at)}</p></div>
                      <RequestStatusBadge status={r.status} />
                    </li>
                  ))}
                </ul>
              )}
              {data!.requests.length > 0 && <Link to={ROUTES.customer.requests} className="mt-4 inline-block text-sm text-white underline underline-offset-4">View all requests</Link>}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
