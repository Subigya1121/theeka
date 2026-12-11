import { useRef, useState, type FormEvent } from 'react'
import { Avatar } from '@/components/common/Avatar'
import { TextField } from '@/components/forms/Field'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/PageHeader'
import { PHONE_HINT } from '@/data/constants'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { checkFile, check, collectErrors, hasErrors, IMAGE_TYPES, type FieldErrors } from '@/lib/validation'
import { supabase } from '@/lib/supabase'
import { updateAccountProfile } from '@/services/account'
import { friendlyMessage } from '@/services/errors'
import { removeFile, uploadFile } from '@/services/storage'

export default function AccountPage() {
  const { user, profile, refresh } = useAuth()
  const toast = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(profile?.full_name ?? '')
  const [phone, setPhone] = useState(profile?.phone ?? '')
  const [errors, setErrors] = useState<FieldErrors<'name' | 'phone'>>({})
  const [busy, setBusy] = useState(false)
  const [pw, setPw] = useState('')
  const [pwError, setPwError] = useState<string>()
  const [pwBusy, setPwBusy] = useState(false)

  async function save(e: FormEvent) {
    e.preventDefault()
    const found = collectErrors({ name: check.length(name, 'Full name', 2, 120), phone: phone.trim() ? check.phone(phone) : undefined })
    setErrors(found)
    if (hasErrors(found)) return
    setBusy(true)
    try {
      await updateAccountProfile(user!.id, { full_name: name.trim(), phone: phone.trim() || null })
      await refresh()
      toast.success('Account details saved.')
    } catch (err) { toast.error(friendlyMessage(err)) } finally { setBusy(false) }
  }

  async function onAvatar(file: File | undefined) {
    if (!file) return
    const problem = checkFile(file, { types: IMAGE_TYPES, maxMb: 2 })
    if (problem) { toast.error(problem); return }
    try {
      const old = profile?.avatar_path
      const path = await uploadFile('avatars', user!.id, file)
      await updateAccountProfile(user!.id, { avatar_path: path })
      if (old) void removeFile('avatars', old).catch(() => undefined)
      await refresh()
      toast.success('Profile photo updated.')
    } catch (err) { toast.error(friendlyMessage(err)) }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault()
    const problem = check.password(pw)
    setPwError(problem)
    if (problem || !supabase) return
    setPwBusy(true)
    const { error } = await supabase.auth.updateUser({ password: pw })
    setPwBusy(false)
    if (error) { toast.error('Could not change your password. Log in again and retry.'); return }
    setPw('')
    toast.success('Password changed.')
  }

  return (
    <div>
      <PageHeader title="Account settings" size="md" />
      <div className="mt-8 grid max-w-2xl gap-10">
        <section aria-labelledby="details" className="space-y-6">
          <h2 id="details" className="text-xs font-medium uppercase tracking-[0.12em] text-silver">Your details</h2>
          <div className="flex items-center gap-5">
            <Avatar name={profile?.full_name || 'You'} path={profile?.avatar_path} className="h-20 w-20" />
            <div>
              <input ref={fileRef} type="file" accept={IMAGE_TYPES.join(',')} className="sr-only" aria-label="Upload profile photo" onChange={(e) => { void onAvatar(e.target.files?.[0]); e.target.value = '' }} />
              <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>Change photo</Button>
              <p className="mt-2 text-xs text-silver">JPG, PNG or WebP, up to 2 MB.</p>
            </div>
          </div>
          <form onSubmit={save} noValidate className="space-y-5">
            <TextField label="Email" value={user?.email ?? ''} disabled readOnly hint="Your sign-in email cannot be changed here." />
            <TextField label="Full name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} required />
            <TextField label="Phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} error={errors.phone} hint={PHONE_HINT} />
            <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</Button>
          </form>
        </section>
        <section aria-labelledby="security" className="space-y-5">
          <h2 id="security" className="text-xs font-medium uppercase tracking-[0.12em] text-silver">Password</h2>
          <form onSubmit={changePassword} noValidate className="space-y-5">
            <TextField label="New password" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} error={pwError} hint="At least 8 characters, with a letter and a number." />
            <Button type="submit" variant="outline" disabled={pwBusy}>{pwBusy ? 'Saving…' : 'Change password'}</Button>
          </form>
          <Notice>Roles and permissions cannot be changed from this page.</Notice>
        </section>
      </div>
    </div>
  )
}
