import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { TextField } from '@/components/forms/Field'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/Feedback'
import { isSupabaseConfigured } from '@/lib/env'
import { supabase } from '@/lib/supabase'
import { check } from '@/lib/validation'
import { ROUTES } from '@/routes/paths'
import { AuthShell } from './AuthShell'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string>()
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setFormError('')
    const problem = check.email(email)
    setError(problem)
    if (problem || !supabase) return
    setBusy(true)
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}${ROUTES.resetPassword}` })
    setBusy(false)
    if (err) { setFormError('Could not send the reset email. Please try again in a moment.'); return }
    setSent(true) // Same message whether or not the address exists, so accounts cannot be probed.
  }

  return (
    <AuthShell title="Reset password" description="Enter your email and we will send you a link to choose a new password."
      footer={<Link to={ROUTES.login} className="text-white underline underline-offset-4">Back to log in</Link>}>
      {sent ? (
        <Notice title="Check your email">If an account exists for {email.trim()}, a reset link is on its way.</Notice>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          {formError && <Notice tone="error">{formError}</Notice>}
          <TextField label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={error} required />
          <Button type="submit" size="lg" className="w-full" disabled={busy || !isSupabaseConfigured}>{busy ? 'Sending…' : 'Send reset link'}</Button>
        </form>
      )}
    </AuthShell>
  )
}
