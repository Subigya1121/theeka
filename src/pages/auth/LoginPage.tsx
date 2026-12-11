import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { CheckboxField, TextField } from '@/components/forms/Field'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/Feedback'
import { useAuth } from '@/context/AuthContext'
import { isSupabaseConfigured } from '@/lib/env'
import { supabase } from '@/lib/supabase'
import { check, collectErrors, hasErrors, type FieldErrors } from '@/lib/validation'
import { ROUTES } from '@/routes/paths'
import { AuthShell } from './AuthShell'

interface LocationState { from?: string; expired?: boolean }

function loginMessage(message: string): string {
  if (/invalid login credentials/i.test(message)) return 'Incorrect email or password.'
  if (/email not confirmed/i.test(message)) return 'Please confirm your email first. Check your inbox for the confirmation link.'
  if (/failed to fetch|network/i.test(message)) return 'Network problem. Check your connection and try again.'
  return 'Could not sign you in. Please try again.'
}

export default function LoginPage() {
  const { status } = useAuth()
  const navigate = useNavigate()
  const state = (useLocation().state ?? {}) as LocationState
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [errors, setErrors] = useState<FieldErrors<'email' | 'password'>>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  if (status === 'authenticated') return <Navigate to={state.from ?? ROUTES.dashboard} replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setFormError('')
    const found = collectErrors({ email: check.email(email), password: check.required(password, 'Password') })
    setErrors(found)
    if (hasErrors(found) || !supabase) return
    setBusy(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (error) { setFormError(loginMessage(error.message)); return }
    navigate(state.from ?? ROUTES.dashboard, { replace: true })
  }

  return (
    <AuthShell
      title="Log in"
      description="Welcome back. Log in to manage your requests, profile and notifications."
      footer={<>New to Theeka? <Link to={ROUTES.register} className="text-white underline underline-offset-4">Create an account</Link></>}
    >
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {state.expired && <Notice title="Your session ended">Please log in again to continue.</Notice>}
        {formError && <Notice tone="error">{formError}</Notice>}
        <TextField label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} required />
        <TextField label="Password" type={showPw ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} required />
        <CheckboxField label="Show password" checked={showPw} onChange={(e) => setShowPw(e.target.checked)} />
        <Button type="submit" size="lg" className="w-full" disabled={busy || !isSupabaseConfigured}>{busy ? 'Logging in…' : 'Log in'}</Button>
        <p className="text-center text-sm"><Link to={ROUTES.forgotPassword} className="text-silver underline underline-offset-4 hover:text-white">Forgot your password?</Link></p>
      </form>
    </AuthShell>
  )
}
