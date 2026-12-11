import { RequestStatusBadge } from '@/components/common/StatusBadge'
import { Spinner } from '@/components/ui/Feedback'
import { REQUEST_STATUS_LABELS } from '@/data/constants'
import { useAsync } from '@/hooks/useAsync'
import { formatDate, formatDateTime } from '@/lib/format'
import { getRequestHistory } from '@/services/requests'
import type { ServiceRequest } from '@/types'

export function RequestHistory({ requestId, version }: { requestId: string; version: string }) {
  const { data, loading, error } = useAsync(() => getRequestHistory(requestId), `${requestId}:${version}`)
  if (loading) return <Spinner className="py-4" label="Loading history…" />
  if (error) return <p className="text-sm text-silver">{error}</p>
  return (
    <ol className="space-y-3 border-l border-graphite pl-5">
      {(data ?? []).map((h) => (
        <li key={h.id} className="relative text-sm">
          <span className="absolute -left-[1.45rem] top-1.5 h-2 w-2 rounded-full bg-white" aria-hidden="true" />
          <p className="text-white">{h.from_status ? `${REQUEST_STATUS_LABELS[h.from_status]} → ${REQUEST_STATUS_LABELS[h.to_status]}` : `Request sent (${REQUEST_STATUS_LABELS[h.to_status]})`}</p>
          {h.message && <p className="mt-1 text-silver">“{h.message}”</p>}
          <p className="mt-1 text-xs text-ash">{formatDateTime(h.created_at)}</p>
        </li>
      ))}
    </ol>
  )
}

export function RequestDetails({ request }: { request: ServiceRequest }) {
  return (
    <dl className="grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2">
      <div className="sm:col-span-2"><dt className="text-ash">Description</dt><dd className="mt-1 whitespace-pre-line text-white">{request.description}</dd></div>
      <div><dt className="text-ash">Location</dt><dd className="mt-1 text-white">{request.location}</dd></div>
      <div><dt className="text-ash">Preferred start</dt><dd className="mt-1 text-white">{request.preferred_date ? formatDate(request.preferred_date) : 'Flexible'}</dd></div>
      <div><dt className="text-ash">Contact</dt><dd className="mt-1 text-white">{request.contact_name} · {request.contact_phone}{request.contact_email ? ` · ${request.contact_email}` : ''}</dd></div>
      <div><dt className="text-ash">Sent</dt><dd className="mt-1 text-white">{formatDate(request.created_at)}</dd></div>
      {request.additional_requirements && <div className="sm:col-span-2"><dt className="text-ash">Additional requirements</dt><dd className="mt-1 whitespace-pre-line text-white">{request.additional_requirements}</dd></div>}
    </dl>
  )
}

export function RequestHeader({ request, subtitle }: { request: ServiceRequest; subtitle: string }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="truncate font-display text-lg font-medium text-white">{request.title}</h3>
        <p className="mt-1 text-sm text-silver">{subtitle}</p>
      </div>
      <RequestStatusBadge status={request.status} />
    </div>
  )
}
