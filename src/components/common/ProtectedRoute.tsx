import { useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { BackendNotice, Spinner } from '@/components/ui/Feedback'
import { Container } from '@/components/ui/Container'
import { Button } from '@/components/ui/Button'
import { useAuth } from '@/context/AuthContext'
import { friendlyMessage } from '@/services/errors'
import { ROUTES } from '@/routes/paths'
import type { AppRole } from '@/types'

/** Guards a group of routes. UI convenience only: the database's RLS is the real enforcement. */
export function ProtectedRoute({ roles }: { roles?: AppRole[] }) {
  const { status, roles: mine, sessionExpired, loadError, refresh } = useAuth()
  const location = useLocation()
  const [retrying, setRetrying] = useState(false)
  const [retryError, setRetryError] = useState('')

  async function retryLoad() {
    if (retrying) return
    setRetrying(true)
    setRetryError('')
    try {
      await refresh()
    } catch (err) {
      setRetryError(friendlyMessage(err))
    } finally {
      setRetrying(false)
    }
  }

  if (status === 'loading') return <Spinner label="Checking your session…" className="min-h-[50vh]" />
  if (status === 'unconfigured') return <Container className="py-16"><BackendNotice /></Container>
  if (status === 'anonymous') {
    return <Navigate to={ROUTES.login} replace state={{ from: location.pathname + location.search, expired: sessionExpired }} />
  }
  if (loadError) {
    return (
      <Container className="py-16">
        <p role="alert" className="text-sm text-silver">{loadError}</p>
        {retryError && <p role="alert" className="mt-3 text-sm text-silver">{retryError}</p>}
        <Button type="button" variant="outline" className="mt-5" onClick={() => void retryLoad()} disabled={retrying}>
          {retrying ? 'Retrying…' : 'Retry loading account'}
        </Button>
      </Container>
    )
  }
  if (roles && !roles.some((r) => mine.includes(r))) {
    return (
      <Container className="py-24 text-center">
        <h1 className="display text-[clamp(2rem,6vw,4rem)]">No access</h1>
        <p className="mx-auto mt-4 max-w-md text-sm text-silver">Your account does not have permission to open this area.</p>
        <Button to={ROUTES.dashboard} className="mt-8">Go to your dashboard</Button>
      </Container>
    )
  }
  return <Outlet />
}
