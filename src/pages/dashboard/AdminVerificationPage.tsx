import { useState, type FormEvent } from 'react'
import { VerificationBadge } from '@/components/common/StatusBadge'
import { TextAreaField } from '@/components/forms/Field'
import { Button } from '@/components/ui/Button'
import { EmptyState, ErrorState, Notice, Spinner } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/PageHeader'
import { useToast } from '@/context/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { formatDate } from '@/lib/format'
import { getAdminProfessionalDetail, listProfessionalsForAdmin, reviewProfessional, type AdminProfessionalRow } from '@/services/admin'
import { friendlyMessage } from '@/services/errors'
import { publicUrl, signedDocumentUrl } from '@/services/storage'
import { cn } from '@/lib/cn'

type Decision = 'verified' | 'more_info_required' | 'rejected'
const DECISIONS: { value: Decision; label: string; help: string }[] = [
  { value: 'verified', label: 'Approve', help: 'Makes the profile public in the directory.' },
  { value: 'more_info_required', label: 'Request more information', help: 'The professional is asked to fix things and resubmit.' },
  { value: 'rejected', label: 'Reject', help: 'The profile stays private. The professional can resubmit.' },
]

function ReviewPanel({ row, onDone }: { row: AdminProfessionalRow; onDone: () => void }) {
  const toast = useToast()
  const { data, loading, error } = useAsync(() => getAdminProfessionalDetail(row.profile.id), row.profile.id)
  const [decision, setDecision] = useState<Decision>('verified')
  const [feedback, setFeedback] = useState('')
  const [note, setNote] = useState('')
  const [fieldError, setFieldError] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function openDoc(path: string) {
    const url = await signedDocumentUrl(path)
    if (url) window.open(url, '_blank', 'noopener,noreferrer')
    else toast.error('Could not open that document.')
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (decision !== 'verified' && !feedback.trim()) { setFieldError('Feedback is required for this decision.'); return }
    setFieldError(undefined)
    setBusy(true)
    try {
      await reviewProfessional(row.profile.id, decision, feedback, note)
      toast.success('Decision recorded and the professional was notified.')
      onDone()
    } catch (err) { toast.error(friendlyMessage(err)) } finally { setBusy(false) }
  }

  if (loading) return <Spinner className="py-6" />
  if (error) return <p className="py-4 text-sm text-silver">{error}</p>
  const d = data!
  const p = row.profile
  return (
    <div className="mt-6 space-y-8 border-t border-graphite pt-6">
      <dl className="grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2">
        <div><dt className="text-ash">Phone</dt><dd className="mt-1 text-white">{row.phone ?? '—'}</dd></div>
        <div><dt className="text-ash">Experience</dt><dd className="mt-1 text-white">{p.years_experience ?? '—'} years</dd></div>
        <div><dt className="text-ash">Languages</dt><dd className="mt-1 text-white">{p.languages.join(', ') || '—'}</dd></div>
        <div><dt className="text-ash">Skills</dt><dd className="mt-1 text-white">{d.skills.map((s) => s.skill).join(', ') || '—'}</dd></div>
        <div className="sm:col-span-2"><dt className="text-ash">Service areas</dt><dd className="mt-1 text-white">{d.locations.map((l) => (l.area ? `${l.area}, ${l.district}` : l.district)).join(' · ') || '—'}</dd></div>
        <div className="sm:col-span-2"><dt className="text-ash">Biography</dt><dd className="mt-1 whitespace-pre-line text-white">{p.bio ?? '—'}</dd></div>
        {p.service_description && <div className="sm:col-span-2"><dt className="text-ash">Service description</dt><dd className="mt-1 whitespace-pre-line text-white">{p.service_description}</dd></div>}
      </dl>

      {d.portfolio.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {d.portfolio.map((item) => <li key={item.id}><img src={publicUrl('portfolio', item.image_path) ?? ''} alt={item.title} loading="lazy" className="aspect-square w-full rounded-xl border border-graphite object-cover" /><p className="mt-1 truncate text-xs text-silver">{item.title}</p></li>)}
        </ul>
      )}

      {d.submissions[0] && d.submissions[0].document_paths.length > 0 && (
        <div>
          <p className="text-xs uppercase tracking-[0.12em] text-silver">Submitted documents (private)</p>
          <ul className="mt-2 flex flex-wrap gap-3">{d.submissions[0].document_paths.map((path, i) => <li key={path}><Button size="sm" variant="outline" onClick={() => void openDoc(path)}>Open document {i + 1}</Button></li>)}</ul>
        </div>
      )}

      {d.notes.length > 0 && (
        <div><p className="text-xs uppercase tracking-[0.12em] text-silver">Previous internal notes</p>
          <ul className="mt-2 space-y-2 text-sm text-silver">{d.notes.map((n) => <li key={n.id}>{formatDate(n.created_at)} — {n.note}</li>)}</ul></div>
      )}

      <form onSubmit={submit} className="space-y-5 rounded-2xl border border-graphite p-5">
        <fieldset>
          <legend className="mb-3 text-sm font-medium text-white">Decision</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            {DECISIONS.map((o) => (
              <label key={o.value} className={cn('cursor-pointer rounded-2xl border p-4 transition-colors', decision === o.value ? 'border-white' : 'border-graphite hover:border-ash')}>
                <input type="radio" name={`d-${p.id}`} value={o.value} checked={decision === o.value} onChange={() => setDecision(o.value)} className="sr-only" />
                <span className="block text-sm font-medium text-white">{o.label}</span><span className="mt-1 block text-xs text-silver">{o.help}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <TextAreaField label="Feedback for the professional" value={feedback} onChange={(e) => setFeedback(e.target.value)} error={fieldError} maxLength={1000} className="min-h-24"
          hint={decision === 'verified' ? 'Optional. The professional can read this.' : 'Required. The professional can read this.'} />
        <TextAreaField label="Internal note (admins only)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} className="min-h-20" hint="Never shown to the professional." />
        <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Record decision'}</Button>
      </form>
    </div>
  )
}

export default function AdminVerificationPage() {
  const { data, loading, error, reload } = useAsync(() => listProfessionalsForAdmin('pending_review'), 'queue')
  const [openId, setOpenId] = useState('')

  return (
    <div>
      <PageHeader title="Verification queue" size="md" description="Profiles waiting for a decision, oldest first." />
      <div className="mt-8 space-y-6">
        <Notice title="Verification is in pilot">Only approve a profile once Theeka has a real-world way to check the person's claims. An approval makes the profile public and shows a Verified badge.</Notice>
        {loading ? <Spinner /> : error ? <ErrorState message={error} onRetry={reload} /> : data!.length === 0 ? (
          <EmptyState title="Queue is empty" description="No profiles are waiting for review." />
        ) : (
          <ul className="space-y-5">
            {data!.map((row) => (
              <li key={row.profile.id} className="rounded-3xl border border-graphite bg-charcoal p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><h3 className="font-display text-lg font-medium text-white">{row.name}</h3><p className="mt-1 text-sm text-silver">{row.profile.title ?? 'No title'} · {row.categoryName ?? 'No category'} · submitted {formatDate(row.profile.submitted_at)}</p></div>
                  <VerificationBadge status={row.profile.verification_status} />
                </div>
                <Button size="sm" variant="outline" className="mt-4" aria-expanded={openId === row.profile.id} onClick={() => setOpenId(openId === row.profile.id ? '' : row.profile.id)}>{openId === row.profile.id ? 'Close' : 'Review'}</Button>
                {openId === row.profile.id && <ReviewPanel row={row} onDone={() => { setOpenId(''); reload() }} />}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
