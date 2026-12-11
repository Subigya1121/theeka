import { useState } from 'react'
import { ProfessionalCard } from '@/components/professionals/ProfessionalCard'
import { Button } from '@/components/ui/Button'
import { EmptyState, ErrorState, Spinner } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/PageHeader'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { friendlyMessage } from '@/services/errors'
import { listSavedProfessionals, unsaveProfessional } from '@/services/saved'
import { ROUTES } from '@/routes/paths'

export default function CustomerSavedPage() {
  const { user } = useAuth()
  const toast = useToast()
  const userId = user!.id
  const [busyId, setBusyId] = useState('')
  const { data, loading, error, reload } = useAsync(() => listSavedProfessionals(userId), userId)

  async function remove(id: string) {
    setBusyId(id)
    try { await unsaveProfessional(userId, id); toast.success('Removed from saved.'); reload() } catch (e) { toast.error(friendlyMessage(e)) } finally { setBusyId('') }
  }

  return (
    <div>
      <PageHeader title="Saved professionals" size="md" description="Professionals you bookmarked. Anyone who is no longer public drops off this list." />
      <div className="mt-8">
        {loading ? <Spinner /> : error ? <ErrorState message={error} onRetry={reload} /> : !data || data.length === 0 ? (
          <EmptyState title="Nothing saved yet" description="Use “Save professional” on a profile to keep it here." action={<Button to={ROUTES.professionals} variant="outline">Browse professionals</Button>} />
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2">
            {data.map((p) => (
              <li key={p.id} className="flex flex-col gap-3">
                <ProfessionalCard pro={p} />
                <Button variant="ghost" size="sm" disabled={busyId === p.id} onClick={() => remove(p.id)}>Remove from saved</Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
