import { useState } from 'react'
import { Link } from 'react-router-dom'
import { TextAreaField } from '@/components/forms/Field'
import { RequestDetails, RequestHeader, RequestHistory } from '@/components/dashboard/RequestParts'
import { Button } from '@/components/ui/Button'
import { EmptyState, ErrorState, Spinner } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/PageHeader'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { formatDate } from '@/lib/format'
import { friendlyMessage } from '@/services/errors'
import { getProfessionalsByIds } from '@/services/professionals'
import { listMyRequests, updateRequestStatus } from '@/services/requests'
import { ROUTES } from '@/routes/paths'
import { cn } from '@/lib/cn'
import type { ServiceRequest } from '@/types'

type Tab = 'active' | 'closed' | 'all'
const ACTIVE = ['pending', 'accepted', 'more_info_required']

function RequestRow({ request, proName, onChanged }: { request: ServiceRequest; proName: string | null; onChanged: () => void }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [reply, setReply] = useState('')
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [busy, setBusy] = useState(false)

  async function run(status: 'cancelled' | 'pending', message?: string) {
    setBusy(true)
    try {
      await updateRequestStatus(request.id, status, message)
      toast.success(status === 'cancelled' ? 'Request cancelled.' : 'Your reply was sent.')
      setReply(''); setConfirmCancel(false); onChanged()
    } catch (err) { toast.error(friendlyMessage(err)) } finally { setBusy(false) }
  }

  const canCancel = ACTIVE.includes(request.status)
  return (
    <li className="rounded-3xl border border-graphite bg-charcoal p-6">
      <RequestHeader request={request} subtitle={`${proName ? `To ${proName}` : 'Open request'} · ${formatDate(request.created_at)}`} />
      {request.status === 'pending' && <p className="mt-3 text-xs text-silver">Waiting for a response. This is not a confirmed booking.</p>}
      {request.status === 'accepted' && <p className="mt-3 text-xs text-silver">The professional accepted your request and may contact you.</p>}
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-4 text-sm text-white underline underline-offset-4">{open ? 'Hide details' : 'View details and history'}</button>
      {open && (
        <div className="mt-6 space-y-6 border-t border-graphite pt-6">
          <RequestDetails request={request} />
          <RequestHistory requestId={request.id} version={request.updated_at} />
        </div>
      )}
      {request.status === 'more_info_required' && (
        <div className="mt-6 space-y-3 border-t border-graphite pt-6">
          <TextAreaField label="Reply with the requested information" value={reply} onChange={(e) => setReply(e.target.value)} maxLength={1000} className="min-h-20" />
          <Button size="sm" disabled={busy || reply.trim().length === 0} onClick={() => run('pending', reply)}>Send reply</Button>
        </div>
      )}
      {canCancel && (
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {confirmCancel ? (
            <>
              <span className="text-sm text-silver">Cancel this request?</span>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => run('cancelled')}>Yes, cancel it</Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmCancel(false)}>Keep it</Button>
            </>
          ) : <Button size="sm" variant="ghost" onClick={() => setConfirmCancel(true)}>Cancel request</Button>}
        </div>
      )}
    </li>
  )
}

export default function CustomerRequestsPage() {
  const { user } = useAuth()
  const userId = user!.id
  const [tab, setTab] = useState<Tab>('active')
  const { data, loading, error, reload } = useAsync(async () => {
    const requests = await listMyRequests(userId)
    const ids = [...new Set(requests.map((r) => r.professional_id).filter((id): id is string => Boolean(id)))]
    const pros = await getProfessionalsByIds(ids)
    return { requests, names: new Map(pros.map((p) => [p.id, p.full_name])) }
  }, userId)

  const shown = (data?.requests ?? []).filter((r) => tab === 'all' || (tab === 'active') === ACTIVE.includes(r.status))
  return (
    <div>
      <PageHeader title="My requests" size="md" description="Track every request you have sent and what has happened to it."
        actions={<Button to={ROUTES.professionals}>Find a professional</Button>} />
      <div role="tablist" aria-label="Filter requests" className="mt-8 flex gap-2">
        {(['active', 'closed', 'all'] as Tab[]).map((t) => (
          <button key={t} role="tab" type="button" aria-selected={tab === t} onClick={() => setTab(t)}
            className={cn('min-h-11 rounded-full border px-5 text-sm capitalize transition-colors', tab === t ? 'border-white bg-white text-void' : 'border-graphite text-silver hover:text-white')}>{t}</button>
        ))}
      </div>
      <div className="mt-8">
        {loading ? <Spinner /> : error ? <ErrorState message={error} onRetry={reload} /> : shown.length === 0 ? (
          <EmptyState title="No requests here" description={tab === 'active' ? 'You have no active requests.' : 'Nothing to show for this filter.'}
            action={<Link to={ROUTES.professionals} className="text-sm text-white underline underline-offset-4">Browse professionals</Link>} />
        ) : (
          <ul className="space-y-5">{shown.map((r) => <RequestRow key={r.id} request={r} proName={r.professional_id ? data!.names.get(r.professional_id) ?? 'a professional' : null} onChanged={reload} />)}</ul>
        )}
      </div>
    </div>
  )
}
