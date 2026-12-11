import { useState } from 'react'
import { TextAreaField } from '@/components/forms/Field'
import { RequestDetails, RequestHeader, RequestHistory } from '@/components/dashboard/RequestParts'
import { Button } from '@/components/ui/Button'
import { EmptyState, ErrorState, Spinner } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/PageHeader'
import { useToast } from '@/context/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { useMyProfessional } from '@/hooks/useMyProfessional'
import { formatDate } from '@/lib/format'
import { friendlyMessage } from '@/services/errors'
import { listIncomingRequests, updateRequestStatus } from '@/services/requests'
import { cn } from '@/lib/cn'
import type { RequestStatus, ServiceRequest } from '@/types'

type Tab = 'incoming' | 'accepted' | 'declined' | 'closed'
const TABS: { key: Tab; label: string; statuses: RequestStatus[] }[] = [
  { key: 'incoming', label: 'Incoming', statuses: ['pending', 'more_info_required'] },
  { key: 'accepted', label: 'Accepted', statuses: ['accepted'] },
  { key: 'declined', label: 'Declined', statuses: ['declined'] },
  { key: 'closed', label: 'Completed / cancelled', statuses: ['completed', 'cancelled'] },
]

function Row({ request, onChanged }: { request: ServiceRequest; onChanged: () => void }) {
  const toast = useToast()
  const [open, setOpen] = useState(request.status === 'pending')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function act(status: RequestStatus, needsMessage = false) {
    if (needsMessage && !message.trim()) { toast.error('Please write what information you need.'); return }
    setBusy(true)
    try {
      await updateRequestStatus(request.id, status, message)
      toast.success('Request updated. The customer has been notified.')
      setMessage(''); onChanged()
    } catch (err) { toast.error(friendlyMessage(err)) } finally { setBusy(false) }
  }

  const s = request.status
  return (
    <li className="rounded-3xl border border-graphite bg-charcoal p-6">
      <RequestHeader request={request} subtitle={`From ${request.contact_name} · ${formatDate(request.created_at)}`} />
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-4 text-sm text-white underline underline-offset-4">{open ? 'Hide details' : 'View details and history'}</button>
      {open && (
        <div className="mt-6 space-y-6 border-t border-graphite pt-6">
          <RequestDetails request={request} />
          <RequestHistory requestId={request.id} version={request.updated_at} />
        </div>
      )}
      {(s === 'pending' || s === 'more_info_required' || s === 'accepted') && (
        <div className="mt-6 space-y-4 border-t border-graphite pt-6">
          <TextAreaField label={s === 'accepted' ? 'Note for the customer (optional)' : 'Message to the customer'} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1000} className="min-h-20"
            hint={s === 'pending' ? 'Required only if you ask for more information.' : undefined} />
          <div className="flex flex-wrap gap-3">
            {s !== 'accepted' && <Button size="sm" disabled={busy} onClick={() => act('accepted')}>Accept</Button>}
            {s === 'pending' && <Button size="sm" variant="outline" disabled={busy} onClick={() => act('more_info_required', true)}>Ask for more information</Button>}
            {s !== 'accepted' && <Button size="sm" variant="outline" disabled={busy} onClick={() => act('declined')}>Decline</Button>}
            {s === 'accepted' && <Button size="sm" disabled={busy} onClick={() => act('completed')}>Mark as completed</Button>}
          </div>
        </div>
      )}
    </li>
  )
}

export default function ProRequestsPage() {
  const mine = useMyProfessional()
  const proId = mine.data?.profile.id ?? ''
  const reqs = useAsync(() => (proId ? listIncomingRequests(proId) : Promise.resolve([])), proId)
  const [tab, setTab] = useState<Tab>('incoming')

  if (mine.loading || (proId && reqs.loading)) return <Spinner />
  if (mine.error) return <ErrorState message={mine.error} onRetry={mine.reload} />
  if (reqs.error) return <ErrorState message={reqs.error} onRetry={reqs.reload} />
  const all = reqs.data ?? []
  const current = TABS.find((t) => t.key === tab)!
  const shown = all.filter((r) => current.statuses.includes(r.status))

  return (
    <div>
      <PageHeader title="Service requests" size="md" description="Requests customers sent to you. Customers see your response straight away." />
      <div role="tablist" aria-label="Request status" className="mt-8 flex flex-wrap gap-2">
        {TABS.map((t) => {
          const n = all.filter((r) => t.statuses.includes(r.status)).length
          return (
            <button key={t.key} role="tab" type="button" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
              className={cn('min-h-11 rounded-full border px-5 text-sm transition-colors', tab === t.key ? 'border-white bg-white text-void' : 'border-graphite text-silver hover:text-white')}>{t.label} ({n})</button>
          )
        })}
      </div>
      <div className="mt-8">
        {shown.length === 0 ? <EmptyState title="Nothing here" description={tab === 'incoming' ? 'No requests are waiting for you.' : 'No requests in this group.'} /> : (
          <ul className="space-y-5">{shown.map((r) => <Row key={r.id} request={r} onChanged={reqs.reload} />)}</ul>
        )}
      </div>
    </div>
  )
}
