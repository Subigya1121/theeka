import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { CheckboxField, TextField } from '@/components/forms/Field'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/Feedback'
import { useAuth } from '@/context/AuthContext'
import { isSupabaseConfigured } from '@/lib/env'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/cn'
import { check, collectErrors, hasErrors, type FieldErrors } from '@/lib/validation'
import { ROUTES } from '@/routes/paths'
import { AuthShell } from './AuthShell'

type AccountType = 'customer' | 'professional'
type Field = 'name' | 'email' | 'password' | 'confirm' | 'ack'

const TYPES: { value: AccountType; title: string; text: string }[] = [
  { value: 'customer', title: 'Customer', text: 'Find professionals and request services.' },
  { value: 'professional', title: 'Professional', text: 'Build a profile and receive requests.' },
]

export default function RegisterPage() {
  const { status } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [type, setType] = useState<AccountType>(params.get('role') === 'professional' ? 'professional' : 'customer')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [ack, setAck] = useState(false)
  const [errors, setErrors] = useState<FieldErrors<Field>>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [checkEmail, setCheckEmail] = useState(false)

  if (status === 'authenticated') return <Navigate to={ROUTES.dashboard} replace />

  // The supplier role does not exist in Phase 2; the link falls back to a customer sign-up.
  const supplierNotice = params.get('role') === 'supplier'

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setFormError('')
    const found = collectErrors<Field>({
      name: check.length(name, 'Full name', 2, 120),
      email: check.email(email),
      password: check.password(password),
      confirm: confirm === password ? undefined : 'Passwords do not match.',
      ack: ack ? undefined : 'Please confirm to continue.',
    })
    setErrors(found)
    if (hasErrors(found) || !supabase) return
    setBusy(true)
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      // `intended_role` is only a hint for the first-run setup. Roles are granted by the database, never from this value.
      options: { data: { full_name: name.trim(), intended_role: type }, emailRedirectTo: `${window.location.origin}${ROUTES.login}` },
    })
    setBusy(false)
    if (error) {
      setFormError(/already registered|already exists/i.test(error.message) ? 'An account with this email already exists. Try logging in.' : /password/i.test(error.message) ? error.message : 'Could not create your account. Please try again.')
      return
    }
    if (data.user && data.user.identities?.length === 0) {
      setFormError('An account with this email may already exist. Try logging in or resetting your password.')
      return
    }
    if (data.session) navigate(ROUTES.dashboard, { replace: true })
    else setCheckEmail(true)
  }

  if (checkEmail) {
    return (
      <AuthShell title="Check your email" description={`We sent a confirmation link to ${email.trim()}. Open it, then log in to continue.`}>
        <Button to={ROUTES.login} size="lg" className="w-full">Go to log in</Button>
        <p className="mt-4 text-center text-xs text-silver">No email? Check your spam folder. Delivery depends on the email settings of your Supabase project.</p>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title="Create account"
      description="Choose how you will use Theeka. You can add the other role later."
      footer={<>Already have an account? <Link to={ROUTES.login} className="text-white underline underline-offset-4">Log in</Link></>}
    >
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {supplierNotice && <Notice title="Suppliers are coming soon">The materials marketplace is not open yet. You can create a customer account for now.</Notice>}
        {formError && <Notice tone="error">{formError}</Notice>}
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-white">I am a…</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {TYPES.map((t) => (
              <label key={t.value} className={cn('cursor-pointer rounded-2xl border p-4 transition-colors', type === t.value ? 'border-white' : 'border-graphite hover:border-ash')}>
                <input type="radio" name="type" value={t.value} checked={type === t.value} onChange={() => setType(t.value)} className="sr-only" />
                <span className="block text-sm font-medium text-white">{t.title}</span>
                <span className="mt-1 block text-xs text-silver">{t.text}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <TextField label="Full name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} required />
        <TextField label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} required />
        <TextField label="Password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} hint="At least 8 characters, with a letter and a number." required />
        <TextField label="Confirm password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} error={errors.confirm} required />
        <CheckboxField checked={ack} onChange={(e) => setAck(e.target.checked)} error={errors.ack}
          label="I understand Theeka is in early development and I confirm the details I give are accurate." />
        <Button type="submit" size="lg" className="w-full" disabled={busy || !isSupabaseConfigured}>{busy ? 'Creating account…' : 'Create account'}</Button>
      </form>
    </AuthShell>
  )
}
