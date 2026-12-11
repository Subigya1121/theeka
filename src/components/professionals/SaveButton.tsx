import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bookmark } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { friendlyMessage } from '@/services/errors'
import { listSavedIds, saveProfessional, unsaveProfessional } from '@/services/saved'
import { ROUTES } from '@/routes/paths'

export function SaveButton({ professionalId }: { professionalId: string }) {
  const { status, user } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const userId = user?.id

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    listSavedIds(userId).then((ids) => { if (!cancelled) setSaved(ids.includes(professionalId)) }).catch(() => undefined)
    return () => { cancelled = true }
  }, [userId, professionalId])

  async function toggle() {
    if (status !== 'authenticated' || !userId) {
      navigate(ROUTES.login, { state: { from: ROUTES.professionalDetail(professionalId) } })
      return
    }
    setBusy(true)
    try {
      if (saved) { await unsaveProfessional(userId, professionalId); setSaved(false); toast.success('Removed from saved professionals.') }
      else { await saveProfessional(userId, professionalId); setSaved(true); toast.success('Saved to your list.') }
    } catch (err) {
      toast.error(friendlyMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Button variant="outline" size="lg" onClick={toggle} disabled={busy} aria-pressed={saved}>
      <Bookmark size={16} aria-hidden="true" fill={saved ? 'currentColor' : 'none'} /> {saved ? 'Saved' : 'Save professional'}
    </Button>
  )
}
