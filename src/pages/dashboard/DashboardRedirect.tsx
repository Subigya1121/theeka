import { useEffect, useRef, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { Container } from '@/components/ui/Container'
import { ErrorState, Spinner } from '@/components/ui/Feedback'
import { useAuth } from '@/context/AuthContext'
import { friendlyMessage } from '@/services/errors'
import { becomeProfessional, loadMyProfessional } from '@/services/professionals'
import { ROUTES } from '@/routes/paths'

/** /dashboard: sends each person to the right area, and finishes first-run professional setup. */
export default function DashboardRedirect() {
  const { user, roles, refresh } = useAuth()
  const [error, setError] = useState('')
  const [retryAttempt, setRetryAttempt] = useState(0)
  const [setupReady, setSetupReady] = useState(false)
  const started = useRef(false)

  // `intended_role` is only a hint; the database function grants the role and creates the profile.
  const wantsProfessional = user?.user_metadata?.intended_role === 'professional'
  const hasProfessionalRole = roles.includes('professional')
  const userId = user?.id

  useEffect(() => {
    if (!wantsProfessional || !userId || started.current) return
    const authenticatedUserId = userId
    started.current = true
    async function ensureProfessionalSetup() {
      try {
        const existingProfile = await loadMyProfessional(authenticatedUserId)
        if (!hasProfessionalRole || !existingProfile) {
          await becomeProfessional()
          await refresh()
          const createdProfile = await loadMyProfessional(authenticatedUserId)
          if (!createdProfile) throw new Error('Professional profile was not available after setup.')
        }
        setSetupReady(true)
      } catch (e: unknown) {
        setError(friendlyMessage(e))
        started.current = false
      }
    }
    void ensureProfessionalSetup()
  }, [wantsProfessional, userId, hasProfessionalRole, refresh, retryAttempt])

  function retrySetup() {
    started.current = false
    setSetupReady(false)
    setError('')
    setRetryAttempt((attempt) => attempt + 1)
  }

  if (error) return <Container className="py-16"><ErrorState message={error} onRetry={retrySetup} /></Container>
  if (wantsProfessional && !setupReady) return <Spinner label="Setting up your professional profile…" className="min-h-[50vh]" />
  if (wantsProfessional && !hasProfessionalRole) {
    return <Container className="py-16"><ErrorState message="Professional access could not be confirmed." onRetry={retrySetup} /></Container>
  }
  if (roles.includes('admin')) return <Navigate to={ROUTES.admin.overview} replace />
  if (roles.includes('professional')) return <Navigate to={ROUTES.professional.overview} replace />
  return <Navigate to={ROUTES.customer.overview} replace />
}
