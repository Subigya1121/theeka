import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { SelectField, TextAreaField, TextField } from '@/components/forms/Field'
import { Avatar } from '@/components/common/Avatar'
import { Button } from '@/components/ui/Button'
import { Container } from '@/components/ui/Container'
import { Notice, Spinner } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/PageHeader'
import { DISTRICTS } from '@/data/locations'
import { PHONE_HINT } from '@/data/constants'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { check, collectErrors, hasErrors, type FieldErrors } from '@/lib/validation'
import { friendlyMessage } from '@/services/errors'
import { listCategories } from '@/services/categories'
import { getProfessional } from '@/services/professionals'
import { createRequest } from '@/services/requests'
import { ROUTES } from '@/routes/paths'

type Field = 'category' | 'title' | 'description' | 'district' | 'date' | 'name' | 'phone' | 'email'

export default function RequestServicePage() {
  const { user, profile } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const professionalId = params.get('professional') ?? ''

  const categories = useAsync(listCategories, 'categories')
  const chosen = useAsync(() => (professionalId ? getProfessional(professionalId) : Promise.resolve(null)), professionalId)

  const [categoryId, setCategoryId] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [district, setDistrict] = useState('')
  const [area, setArea] = useState('')
  const [date, setDate] = useState('')
  const [name, setName] = useState(profile?.full_name ?? '')
  const [phone, setPhone] = useState(profile?.phone ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [extra, setExtra] = useState('')
  const [errors, setErrors] = useState<FieldErrors<Field>>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  const pro = chosen.data
  const [today] = useState(() => new Date().toISOString().slice(0, 10))
  // Until the person picks one, default to the chosen professional's own category.
  const effectiveCategory = categoryId || pro?.category_id || ''

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setFormError('')
    const found = collectErrors<Field>({
      category: check.required(effectiveCategory, 'Service category'),
      title: check.length(title, 'Project title', 3, 120),
      description: check.length(description, 'Description', 10, 4000),
      district: check.required(district, 'District'),
      date: check.futureDate(date, 'Preferred date'),
      name: check.length(name, 'Your name', 2, 120),
      phone: check.phone(phone),
      email: email.trim() ? check.email(email) : undefined,
    })
    setErrors(found)
    if (hasErrors(found) || !user) return
    setBusy(true)
    try {
      await createRequest({
        customerId: user.id, professionalId: pro?.id ?? null, categoryId: effectiveCategory || null, title, description,
        location: area.trim() ? `${area.trim()}, ${district}` : district,
        preferredDate: date || null, contactName: name, contactPhone: phone, contactEmail: email || null,
        additionalRequirements: extra || null,
      })
      toast.success('Request sent. It stays pending until the professional responds.')
      navigate(ROUTES.customer.requests)
    } catch (err) {
      setFormError(friendlyMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Container className="py-12 sm:py-16">
      <PageHeader eyebrow="Request a service" title="Tell us about your project" size="md"
        description="Your request goes to the professional you choose, or to the Theeka team if you leave it open. Nothing is confirmed until a professional accepts." />

      <form onSubmit={onSubmit} noValidate className="mt-10 grid max-w-3xl gap-6">
        {formError && <Notice tone="error">{formError}</Notice>}

        {professionalId && (
          chosen.loading ? <Spinner label="Loading professional…" className="py-4" /> :
          pro ? (
            <div className="flex items-center gap-4 rounded-2xl border border-graphite bg-charcoal p-4">
              <Avatar name={pro.full_name} path={pro.avatar_path} />
              <div className="flex-1">
                <p className="text-xs uppercase tracking-[0.12em] text-silver">Requesting</p>
                <Link to={ROUTES.professionalDetail(pro.id)} className="font-medium text-white underline-offset-4 hover:underline">{pro.full_name}</Link>
                <p className="text-sm text-silver">{pro.title}</p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setParams({}, { replace: true })}>Send as open request</Button>
            </div>
          ) : <Notice title="Professional not available">That profile is not public, so this will be an open request instead.</Notice>
        )}

        <SelectField label="Service category" value={effectiveCategory} onChange={(e) => setCategoryId(e.target.value)} placeholder="Choose a category" error={errors.category} required
          options={(categories.data ?? []).map((c) => ({ value: c.id, label: c.name }))} />
        <TextField label="Project title" value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} maxLength={120} required />
        <TextAreaField label="Project description" value={description} onChange={(e) => setDescription(e.target.value)} error={errors.description} maxLength={4000}
          hint="What needs doing, the size of the job, and anything the professional should know." required />
        <div className="grid gap-6 sm:grid-cols-2">
          <SelectField label="District" value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="Choose a district" error={errors.district} required
            options={DISTRICTS.map((d) => ({ value: d, label: d }))} />
          <TextField label="Area or address (optional)" value={area} onChange={(e) => setArea(e.target.value)} maxLength={80} />
        </div>
        <TextField label="Preferred start date (optional)" type="date" value={date} onChange={(e) => setDate(e.target.value)} error={errors.date} min={today} />

        <fieldset className="grid gap-6 rounded-3xl border border-graphite p-6 sm:grid-cols-2">
          <legend className="px-2 text-xs font-medium uppercase tracking-[0.12em] text-silver">Contact information</legend>
          <TextField label="Your name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} autoComplete="name" required />
          <TextField label="Phone number" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} error={errors.phone} hint={PHONE_HINT} autoComplete="tel" required />
          <div className="sm:col-span-2"><TextField label="Email (optional)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} autoComplete="email" /></div>
        </fieldset>

        <TextAreaField label="Additional requirements (optional)" value={extra} onChange={(e) => setExtra(e.target.value)} maxLength={2000} className="min-h-20" />
        <div className="flex flex-wrap gap-3">
          <Button type="submit" size="lg" disabled={busy}>{busy ? 'Sending…' : 'Send request'}</Button>
          <Button variant="outline" size="lg" to={pro ? ROUTES.professionalDetail(pro.id) : ROUTES.professionals}>Cancel</Button>
        </div>
      </form>
    </Container>
  )
}
