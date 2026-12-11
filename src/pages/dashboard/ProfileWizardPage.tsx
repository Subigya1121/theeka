import { useEffect, useRef, useState, type FormEvent } from 'react'
import { LoaderCircle, Trash2 } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { Avatar } from '@/components/common/Avatar'
import { VerificationBadge } from '@/components/common/StatusBadge'
import { CheckboxField, SelectField, TextAreaField, TextField } from '@/components/forms/Field'
import { LanguagesPicker, LocationsEditor, PortfolioManager, SkillsEditor } from '@/components/dashboard/ProfileManagers'
import { Button } from '@/components/ui/Button'
import { ErrorState, Notice, Spinner } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/PageHeader'
import { AVAILABILITY_LABELS, LANGUAGES, PHONE_HINT } from '@/data/constants'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { useMyProfessional } from '@/hooks/useMyProfessional'
import { computeCompletion, percentComplete } from '@/lib/completion'
import { check, checkFile, collectErrors, DOC_TYPES, hasErrors, IMAGE_TYPES, type FieldErrors } from '@/lib/validation'
import { updateAccountProfile } from '@/services/account'
import { listCategories } from '@/services/categories'
import { friendlyMessage } from '@/services/errors'
import {
  deleteVerificationDocumentDraft, listVerificationDocumentDrafts, markVerificationDocumentDraftDeleting,
  saveVerificationDocumentDraft, submitForVerification, updateMyProfessional,
  type MyProfessional, type VerificationDocumentDraft,
} from '@/services/professionals'
import { createUploadPath, removeFile, uploadFile, uploadFileAtPath, verificationDocumentExists } from '@/services/storage'
import { cn } from '@/lib/cn'
import type { Availability, ContactPreference } from '@/types'

const STEPS = ['Basic information', 'Professional details', 'Service details', 'Portfolio', 'Review and submit']

interface StepProps { mine: MyProfessional; onChanged: () => void; goNext: () => void; goBack: () => void; step: number }

function StepNav({ step, goBack, children }: { step: number; goBack: () => void; children: React.ReactNode }) {
  return (
    <div className="mt-10 flex flex-wrap items-center gap-3 border-t border-graphite pt-6">
      {step > 1 && <Button variant="outline" size="lg" onClick={goBack}>Back</Button>}
      {children}
    </div>
  )
}

// ---------------------------------------------------------------- step 1
function BasicStep({ onChanged, goNext, goBack, step }: StepProps) {
  const { user, profile, refresh } = useAuth()
  const toast = useToast()
  const [name, setName] = useState(profile?.full_name ?? '')
  const [phone, setPhone] = useState(profile?.phone ?? '')
  const [errors, setErrors] = useState<FieldErrors<'name' | 'phone'>>({})
  const [busy, setBusy] = useState(false)

  async function save(andContinue: boolean) {
    const found = collectErrors({ name: check.length(name, 'Full name', 2, 120), phone: check.phone(phone) })
    setErrors(found)
    if (hasErrors(found)) return
    setBusy(true)
    try {
      await updateAccountProfile(user!.id, { full_name: name.trim(), phone: phone.trim() })
      await refresh(); onChanged()
      toast.success('Saved.')
      if (andContinue) goNext()
    } catch (err) { toast.error(friendlyMessage(err)) } finally { setBusy(false) }
  }

  async function onPhoto(file: File | undefined) {
    if (!file) return
    const problem = checkFile(file, { types: IMAGE_TYPES, maxMb: 2 })
    if (problem) { toast.error(problem); return }
    try {
      const old = profile?.avatar_path
      const path = await uploadFile('avatars', user!.id, file)
      await updateAccountProfile(user!.id, { avatar_path: path })
      if (old) void removeFile('avatars', old).catch(() => undefined)
      await refresh(); onChanged(); toast.success('Photo updated.')
    } catch (err) { toast.error(friendlyMessage(err)) }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-5">
        <Avatar name={name || 'You'} path={profile?.avatar_path} className="h-20 w-20" />
        <div>
          <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-ash px-5 text-sm text-white transition-colors hover:border-white hover:bg-charcoal">
            Upload photo
            <input type="file" accept={IMAGE_TYPES.join(',')} className="sr-only" onChange={(e) => { void onPhoto(e.target.files?.[0]); e.target.value = '' }} />
          </label>
          <p className="mt-2 text-xs text-silver">A clear, professional photo. JPG, PNG or WebP, up to 2 MB.</p>
        </div>
      </div>
      <TextField label="Email" value={user?.email ?? ''} disabled readOnly />
      <TextField label="Full name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} required />
      <TextField label="Phone number" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} error={errors.phone} hint={`${PHONE_HINT}. Only the Theeka team can see this unless you choose to share it.`} required />
      <StepNav step={step} goBack={goBack}>
        <Button size="lg" disabled={busy} onClick={() => save(true)}>Save and continue</Button>
        <Button variant="ghost" size="lg" disabled={busy} onClick={() => save(false)}>Save draft</Button>
      </StepNav>
    </div>
  )
}

// ---------------------------------------------------------------- step 2
function ProfessionalStep({ mine, onChanged, goNext, goBack, step }: StepProps) {
  const { user } = useAuth()
  const toast = useToast()
  const categories = useAsync(listCategories, 'categories')
  const p = mine.profile
  const [category, setCategory] = useState(p.category_id ?? '')
  const [title, setTitle] = useState(p.title ?? '')
  const [years, setYears] = useState(p.years_experience != null ? String(p.years_experience) : '')
  const [bio, setBio] = useState(p.bio ?? '')
  const [errors, setErrors] = useState<FieldErrors<'category' | 'title' | 'years' | 'bio'>>({})
  const [busy, setBusy] = useState(false)

  async function save(andContinue: boolean) {
    const found = collectErrors({
      category: check.required(category, 'Category'),
      title: check.length(title, 'Professional title', 3, 100),
      years: check.number(years, 'Years of experience', 0, 60),
      bio: check.length(bio, 'Biography', 30, 2000),
    })
    setErrors(found)
    if (hasErrors(found)) return
    setBusy(true)
    try {
      await updateMyProfessional(user!.id, { category_id: category, title: title.trim(), years_experience: Number(years), bio: bio.trim() })
      onChanged(); toast.success('Saved.')
      if (andContinue) goNext()
    } catch (err) { toast.error(friendlyMessage(err)) } finally { setBusy(false) }
  }

  return (
    <div className="space-y-6">
      <SelectField label="Professional category" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Choose your category" error={errors.category} required
        options={(categories.data ?? []).map((c) => ({ value: c.id, label: c.name }))} />
      <TextField label="Professional title" value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} placeholder="e.g. Residential Civil Engineer" maxLength={100} required />
      <TextField label="Years of experience" type="number" min={0} max={60} value={years} onChange={(e) => setYears(e.target.value)} error={errors.years} required />
      <TextAreaField label="Biography" value={bio} onChange={(e) => setBio(e.target.value)} error={errors.bio} maxLength={2000} className="min-h-40"
        hint={`${bio.trim().length}/2000 — at least 30 characters. Describe your work, qualifications and the projects you do best.`} required />
      <SkillsEditor mine={mine} onChanged={onChanged} />
      <StepNav step={step} goBack={goBack}>
        <Button size="lg" disabled={busy} onClick={() => save(true)}>Save and continue</Button>
        <Button variant="ghost" size="lg" disabled={busy} onClick={() => save(false)}>Save draft</Button>
      </StepNav>
    </div>
  )
}

// ---------------------------------------------------------------- step 3
function ServiceStep({ mine, onChanged, goNext, goBack, step }: StepProps) {
  const { user } = useAuth()
  const toast = useToast()
  const p = mine.profile
  const [languages, setLanguages] = useState<string[]>(p.languages)
  const [availability, setAvailability] = useState<Availability>(p.availability)
  const [contact, setContact] = useState<ContactPreference>(p.contact_preference)
  const [description, setDescription] = useState(p.service_description ?? '')
  const [busy, setBusy] = useState(false)

  async function save(andContinue: boolean) {
    setBusy(true)
    try {
      await updateMyProfessional(user!.id, { languages, availability, contact_preference: contact, service_description: description.trim() || null })
      onChanged(); toast.success('Saved.')
      if (andContinue) goNext()
    } catch (err) { toast.error(friendlyMessage(err)) } finally { setBusy(false) }
  }

  return (
    <div className="space-y-8">
      <LocationsEditor mine={mine} onChanged={onChanged} />
      <LanguagesPicker selected={languages} onChange={setLanguages} options={LANGUAGES} />
      <SelectField label="Availability" value={availability} onChange={(e) => setAvailability(e.target.value as Availability)}
        options={(Object.keys(AVAILABILITY_LABELS) as Availability[]).map((a) => ({ value: a, label: AVAILABILITY_LABELS[a] }))} hint="Weekly working hours can be set later under Availability." />
      <SelectField label="Preferred contact method" value={contact} onChange={(e) => setContact(e.target.value as ContactPreference)}
        options={[{ value: 'platform', label: 'Through Theeka' }, { value: 'phone', label: 'Phone' }, { value: 'email', label: 'Email' }]} />
      <TextAreaField label="Service description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000}
        hint="What you offer, how you work, typical project sizes." />
      <StepNav step={step} goBack={goBack}>
        <Button size="lg" disabled={busy} onClick={() => save(true)}>Save and continue</Button>
        <Button variant="ghost" size="lg" disabled={busy} onClick={() => save(false)}>Save draft</Button>
      </StepNav>
    </div>
  )
}

// ---------------------------------------------------------------- step 4
function PortfolioStep({ mine, onChanged, goNext, goBack, step }: StepProps) {
  return (
    <div>
      <PortfolioManager mine={mine} onChanged={onChanged} />
      <StepNav step={step} goBack={goBack}><Button size="lg" onClick={goNext}>Continue</Button></StepNav>
    </div>
  )
}

// ---------------------------------------------------------------- step 5
function ReviewStep({ mine, onChanged, goBack, goTo }: StepProps & { goTo: (s: number) => void }) {
  const { user, profile } = useAuth()
  const toast = useToast()
  const [terms, setTerms] = useState(false)
  type DocumentState = 'saved' | 'reserving' | 'uploading' | 'uncertain' | 'deleting' | 'removing'
  type DocumentItem = Pick<VerificationDocumentDraft, 'object_path' | 'file_name'> & { state: DocumentState }
  const [docs, setDocs] = useState<DocumentItem[]>([])
  const docsRef = useRef<DocumentItem[]>([])
  const [busy, setBusy] = useState(false)
  const drafts = useAsync(() => user ? listVerificationDocumentDrafts() : Promise.resolve([]), user?.id ?? '')
  const items = computeCompletion(profile, mine)
  const missing = items.filter((i) => i.required && !i.done)
  const status = mine.profile.verification_status
  const editable = status === 'draft' || status === 'rejected' || status === 'more_info_required'
  const docsBusy = docs.some((doc) => ['reserving', 'uploading', 'deleting', 'removing'].includes(doc.state))

  useEffect(() => {
    if (!drafts.data) return
    const saved = drafts.data.map((doc) => ({
        object_path: doc.object_path, file_name: doc.file_name,
        state: doc.state === 'deleting' ? 'deleting' as const : 'saved' as const,
      }))
    const pending = docsRef.current.filter((doc) => doc.state !== 'saved' && !saved.some((item) => item.object_path === doc.object_path))
    const next = [...saved, ...pending]
    docsRef.current = next
    setDocs(next)
  }, [drafts.data])

  function setDocument(path: string, state: DocumentState) {
    const next = docsRef.current.map((doc) => doc.object_path === path ? { ...doc, state } : doc)
    docsRef.current = next
    setDocs(next)
  }

  function removeLocalDocument(path: string) {
    const next = docsRef.current.filter((doc) => doc.object_path !== path)
    docsRef.current = next
    setDocs(next)
  }

  async function onDoc(file: File | undefined) {
    if (!file) return
    if (docsRef.current.length >= 5) { toast.error('You can attach at most 5 documents.'); return }
    const problem = checkFile(file, { types: DOC_TYPES, maxMb: 10 })
    if (problem) { toast.error(problem); return }
    const path = createUploadPath(user!.id, file)
    const next = [...docsRef.current, { object_path: path, file_name: file.name, state: 'reserving' as const }]
    docsRef.current = next
    setDocs(next)
    let reserved = false
    try {
      await saveVerificationDocumentDraft(path, file.name)
      reserved = true
      setDocument(path, 'uploading')
      await uploadFileAtPath('verification-docs', path, file)
      setDocument(path, 'saved')
      toast.success('Document attached.')
    } catch (err) {
      setDocument(path, 'uncertain')
      if (!reserved) {
        try {
          const currentDrafts = await listVerificationDocumentDrafts()
          if (!currentDrafts.some((doc) => doc.object_path === path)) removeLocalDocument(path)
        } catch { /* Keep the path visible when the reservation result is uncertain. */ }
      }
      toast.error(reserved ? 'Upload could not be confirmed. The saved reference is retained; try submitting or remove it.' : friendlyMessage(err))
    }
  }

  async function removeDocument(path: string) {
    const doc = docsRef.current.find((item) => item.object_path === path)
    if (!doc || doc.state === 'reserving' || doc.state === 'uploading') return
    setDocument(path, 'removing')
    try {
      await markVerificationDocumentDraftDeleting(path)
      try {
        await removeFile('verification-docs', path)
      } catch (err) {
        if (await verificationDocumentExists(path)) throw err
      }
      await deleteVerificationDocumentDraft(path)
      removeLocalDocument(path)
      toast.success('Document removed.')
    } catch (err) {
      setDocument(path, 'deleting')
      toast.error(friendlyMessage(err))
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (missing.length > 0 || !terms || drafts.loading || drafts.error || busy
      || docsRef.current.some((doc) => ['reserving', 'uploading', 'deleting', 'removing'].includes(doc.state))) return
    setBusy(true)
    try {
      await submitForVerification(docsRef.current.map((doc) => doc.object_path))
      onChanged(); toast.success('Submitted for review. The Theeka team will review your profile.')
    } catch (err) {
      toast.error(`We could not confirm submission. Your saved documents were retained; refresh to check the review status before retrying. ${friendlyMessage(err)}`)
    } finally { setBusy(false) }
  }

  return (
    <form onSubmit={submit} className="space-y-8">
      <div className="flex flex-wrap items-center gap-3"><span className="text-sm text-silver">Current status</span><VerificationBadge status={status} /></div>
      {mine.profile.review_feedback && <Notice title="Message from the reviewer">{mine.profile.review_feedback}</Notice>}

      <ul className="divide-y divide-graphite rounded-2xl border border-graphite" aria-label="Profile checklist">
        {items.map((i) => (
          <li key={i.key} className="flex items-center justify-between gap-3 p-4 text-sm">
            <span className={i.done ? 'text-white' : 'text-silver'}>{i.done ? '✓' : '○'} {i.label}{!i.required && <span className="text-ash"> (recommended)</span>}</span>
            {!i.done && <button type="button" onClick={() => goTo(i.step)} className="text-white underline underline-offset-4">Fix</button>}
          </li>
        ))}
      </ul>

      {editable ? (
        <>
          <section aria-labelledby="docs">
            <h3 id="docs" className="text-xs font-medium uppercase tracking-[0.12em] text-silver">Supporting documents (optional)</h3>
            <p className="mt-2 text-sm text-silver">Attach a document only if the Theeka team asks for one, such as a professional licence. Do not upload ID numbers or anything you are not asked for. Files are stored privately and only you and reviewers can open them.</p>
            <label className="mt-4 inline-flex min-h-11 cursor-pointer items-center rounded-full border border-ash px-5 text-sm text-white transition-colors hover:border-white hover:bg-charcoal">
              Attach a file
              <input type="file" accept={DOC_TYPES.join(',')} className="sr-only" disabled={drafts.loading || !!drafts.error || busy || docs.length >= 5} onChange={(e) => { void onDoc(e.target.files?.[0]); e.target.value = '' }} />
            </label>
            {drafts.loading && <p className="mt-3 text-sm text-silver">Loading saved attachments…</p>}
            {drafts.error && <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-white" role="alert"><span>{drafts.error}</span><Button type="button" size="sm" variant="outline" onClick={drafts.reload}>Retry loading</Button></div>}
            {docs.length > 0 && <ul className="mt-3 space-y-2 text-sm text-silver">{docs.map((doc) => (
              <li key={doc.object_path} className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate">{doc.file_name}{doc.state === 'reserving' ? ' · Saving reference…' : doc.state === 'uploading' ? ' · Uploading…' : doc.state === 'uncertain' ? ' · Upload status uncertain' : doc.state === 'deleting' ? ' · Removal pending' : doc.state === 'removing' ? ' · Removing…' : ' · Attached'}</span>
                <button type="button" aria-label={`Remove ${doc.file_name}`} title={`Remove ${doc.file_name}`} disabled={busy || doc.state === 'reserving' || doc.state === 'uploading' || doc.state === 'removing'} onClick={() => void removeDocument(doc.object_path)} className="shrink-0 rounded-full p-2 text-silver hover:text-white disabled:opacity-50">
                  {doc.state === 'removing' || doc.state === 'reserving' || doc.state === 'uploading' ? <LoaderCircle size={16} className="animate-spin" /> : <Trash2 size={16} />}
                </button>
              </li>
            ))}</ul>}
          </section>
          <Notice title="Verification is in pilot">Theeka's review process is still being set up. Submitting your profile asks the team to review it; it does not guarantee approval, and your profile stays private until a reviewer approves it.</Notice>
          <CheckboxField checked={terms} onChange={(e) => setTerms(e.target.checked)} label="I confirm the information in my profile is accurate and I agree to Theeka's professional terms (final terms to be published)." />
          {missing.length > 0 && <p role="alert" className="text-sm text-white">⚠ Complete the required items above before submitting.</p>}
          <div className="flex flex-wrap items-center gap-3 border-t border-graphite pt-6">
            <Button variant="outline" size="lg" onClick={goBack}>Back</Button>
            <Button type="submit" size="lg" disabled={busy || drafts.loading || !!drafts.error || docsBusy || missing.length > 0 || !terms}>{busy ? 'Submitting…' : status === 'draft' ? 'Submit for review' : 'Resubmit for review'}</Button>
          </div>
        </>
      ) : (
        <Notice title={status === 'pending_review' ? 'Awaiting review' : 'You are verified'}>
          {status === 'pending_review' ? 'Your profile is with the Theeka team. You will get a notification when a decision is made.' : 'Your profile is public in the professional directory.'}
        </Notice>
      )}
    </form>
  )
}

// ---------------------------------------------------------------- page
export default function ProfileWizardPage() {
  const { profile } = useAuth()
  const { data: mine, loading, error, reload } = useMyProfessional()
  const [params, setParams] = useSearchParams()
  const step = Math.min(5, Math.max(1, Number(params.get('step')) || 1))
  const goTo = (s: number) => setParams({ step: String(Math.min(5, Math.max(1, s))) }, { replace: true })

  if (loading) return <Spinner />
  if (error) return <ErrorState message={error} onRetry={reload} />
  if (!mine) return <ErrorState message="No professional profile found for this account." />

  const percent = percentComplete(computeCompletion(profile, mine))
  const props: StepProps = { mine, onChanged: reload, goNext: () => goTo(step + 1), goBack: () => goTo(step - 1), step }

  return (
    <div>
      <PageHeader title="My profile" size="md" description="Build your professional profile in five steps. Your progress saves as you go, so you can finish later." />
      <div className="mt-8 flex items-center gap-4" aria-label={`Profile ${percent}% complete`}>
        <div className="h-1 flex-1 rounded-full bg-graphite"><div className="h-1 rounded-full bg-white transition-all" style={{ width: `${percent}%` }} /></div>
        <span className="text-xs text-silver">{percent}% complete</span>
      </div>
      <nav aria-label="Profile steps" className="mt-6 flex gap-2 overflow-x-auto pb-2">
        {STEPS.map((label, i) => (
          <button key={label} type="button" onClick={() => goTo(i + 1)} aria-current={step === i + 1 ? 'step' : undefined}
            className={cn('flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm transition-colors', step === i + 1 ? 'border-white bg-white text-void' : 'border-graphite text-silver hover:text-white')}>
            <span className="font-medium">{i + 1}</span><span className="hidden sm:inline">{label}</span>
          </button>
        ))}
      </nav>
      <section aria-labelledby="step-title" className="mt-8 max-w-2xl">
        <h2 id="step-title" className="mb-6 font-display text-2xl font-light uppercase tracking-tight">{STEPS[step - 1]}</h2>
        {step === 1 && <BasicStep {...props} />}
        {step === 2 && <ProfessionalStep {...props} />}
        {step === 3 && <ServiceStep {...props} />}
        {step === 4 && <PortfolioStep {...props} />}
        {step === 5 && <ReviewStep {...props} goTo={goTo} />}
      </section>
    </div>
  )
}
