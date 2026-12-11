import { useState } from 'react'
import { Link } from 'react-router-dom'
import { RequestStatusBadge, VerificationBadge } from '@/components/common/StatusBadge'
import { SelectField } from '@/components/forms/Field'
import { EmptyState, ErrorState, Spinner } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/PageHeader'
import { REQUEST_STATUS_LABELS, VERIFICATION_LABELS } from '@/data/constants'
import { useAsync } from '@/hooks/useAsync'
import { formatDate } from '@/lib/format'
import { listAccounts, listAllRequests, listProfessionalsForAdmin } from '@/services/admin'
import { ROUTES } from '@/routes/paths'
import type { RequestStatus, VerificationStatus } from '@/types'

const th = 'px-4 py-3 text-left text-xs font-medium uppercase tracking-[0.12em] text-silver'
const td = 'px-4 py-4 text-sm text-white'

export function AdminProfessionalsPage() {
  const [status, setStatus] = useState<VerificationStatus | ''>('')
  const { data, loading, error, reload } = useAsync(() => listProfessionalsForAdmin(status || undefined), status)
  return (
    <div>
      <PageHeader title="Professionals" size="md" description="Every professional account and its verification status." />
      <div className="mt-8 max-w-xs">
        <SelectField label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value as VerificationStatus | '')} placeholder="All statuses"
          options={(Object.keys(VERIFICATION_LABELS) as VerificationStatus[]).map((k) => ({ value: k, label: VERIFICATION_LABELS[k] }))} />
      </div>
      <div className="mt-8">
        {loading ? <Spinner /> : error ? <ErrorState message={error} onRetry={reload} /> : data!.length === 0 ? <EmptyState title="No professionals" /> : (
          <div className="relative overflow-x-auto rounded-3xl border border-graphite">
            <table className="w-full min-w-[40rem]">
              <thead className="border-b border-graphite"><tr><th className={th}>Name</th><th className={th}>Category</th><th className={th}>Status</th><th className={th}>Submitted</th><th className={th}><span className="sr-only">Profile</span></th></tr></thead>
              <tbody className="divide-y divide-graphite">
                {data!.map((r) => (
                  <tr key={r.profile.id}>
                    <td className={td}>{r.name}<span className="block text-xs text-silver">{r.profile.title ?? ''}</span></td>
                    <td className={td}>{r.categoryName ?? '—'}</td>
                    <td className={td}><VerificationBadge status={r.profile.verification_status} /></td>
                    <td className={td}>{formatDate(r.profile.submitted_at)}</td>
                    <td className={td}>{r.profile.verification_status === 'verified' && <Link to={ROUTES.professionalDetail(r.profile.id)} className="underline underline-offset-4">View public profile</Link>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

export function AdminCustomersPage() {
  const { data, loading, error, reload } = useAsync(listAccounts, 'accounts')
  return (
    <div>
      <PageHeader title="Customers and accounts" size="md" description="All registered accounts, newest first (up to 300). Admin access can only be granted in the database." />
      <div className="mt-8">
        {loading ? <Spinner /> : error ? <ErrorState message={error} onRetry={reload} /> : data!.length === 0 ? <EmptyState title="No accounts yet" /> : (
          <div className="relative overflow-x-auto rounded-3xl border border-graphite">
            <table className="w-full min-w-[36rem]">
              <thead className="border-b border-graphite"><tr><th className={th}>Name</th><th className={th}>Phone</th><th className={th}>Roles</th><th className={th}>Joined</th></tr></thead>
              <tbody className="divide-y divide-graphite">
                {data!.map((a) => (
                  <tr key={a.id}><td className={td}>{a.full_name || 'Unnamed'}</td><td className={td}>{a.phone ?? '—'}</td><td className={td}>{a.roles.join(', ')}</td><td className={td}>{formatDate(a.created_at)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

export function AdminRequestsPage() {
  const [status, setStatus] = useState<RequestStatus | ''>('')
  const { data, loading, error, reload } = useAsync(() => listAllRequests(status || undefined), status)
  return (
    <div>
      <PageHeader title="Service requests" size="md" description="Every request on the platform, including open requests with no chosen professional." />
      <div className="mt-8 max-w-xs">
        <SelectField label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value as RequestStatus | '')} placeholder="All statuses"
          options={(Object.keys(REQUEST_STATUS_LABELS) as RequestStatus[]).map((k) => ({ value: k, label: REQUEST_STATUS_LABELS[k] }))} />
      </div>
      <div className="mt-8">
        {loading ? <Spinner /> : error ? <ErrorState message={error} onRetry={reload} /> : data!.length === 0 ? <EmptyState title="No requests" /> : (
          <div className="relative overflow-x-auto rounded-3xl border border-graphite">
            <table className="w-full min-w-[40rem]">
              <thead className="border-b border-graphite"><tr><th className={th}>Request</th><th className={th}>Customer</th><th className={th}>Assigned</th><th className={th}>Status</th><th className={th}>Sent</th></tr></thead>
              <tbody className="divide-y divide-graphite">
                {data!.map((r) => (
                  <tr key={r.id}><td className={td}>{r.title}<span className="block text-xs text-silver">{r.location}</span></td><td className={td}>{r.contact_name}</td><td className={td}>{r.professional_id ? 'Professional' : 'Open'}</td><td className={td}><RequestStatusBadge status={r.status} /></td><td className={td}>{formatDate(r.created_at)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
