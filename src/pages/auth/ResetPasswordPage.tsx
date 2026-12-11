import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { TextField } from '@/components/forms/Field'
import { Button } from '@/components/ui/Button'
import { Notice, Spinner } from '@/components/ui/Feedback'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { supabase } from '@/lib/supabase'
import { check, collectErrors, hasErrors, type FieldErrors } from '@/lib/validation'
import { ROUTES } from '@/routes/paths'
import { AuthShell } from './AuthShell'

/** Landing page for the link in the password-reset email (Supabase signs the person in with a recovery session). */
export default function ResetPasswordPage() {
  const { status } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<FieldErrors<'password' | 'confirm'>>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setFormError('')
    const found = collectErrors({ password: check.password(password), confirm: confirm === password ? undefined : 'Passwords do not match.' })
    setErrors(found)
    if (hasErrors(found) || !supabase) return
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) { setFormError('Could not update your password. The link may have expired — request a new one.'); return }
    toast.success('Password updated.')
    navigate(ROUTES.dashboard, { replace: true })
  }

  if (status === 'loading') return <AuthShell title="New password"><Spinner label="Checking your link…" /></AuthShell>
  if (status !== 'authenticated') {
    return (
      <AuthShell title="Link expired" description="This reset link is invalid or has expired."
        footer={<Link to={ROUTES.forgotPassword} className="text-white underline underline-offset-4">Request a new link</Link>}>
        <Notice>Reset links can only be used once and expire after a short time.</Notice>
      </AuthShell>
    )
  }
  return (
    <AuthShell title="New password" description="Choose a new password for your account.">
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {formError && <Notice tone="error">{formError}</Notice>}
        <TextField label="New password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} hint="At least 8 characters, with a letter and a number." required />
        <TextField label="Confirm new password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} error={errors.confirm} required />
        <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</Button>
      </form>
    </AuthShell>
  )
}
