import { isRouteErrorResponse, useRouteError } from 'react-router-dom'
import { Container } from '@/components/ui/Container'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/routes/paths'

export default function RouteErrorPage() {
  const error = useRouteError()
  const detail = isRouteErrorResponse(error) ? `${error.status} ${error.statusText}` : error instanceof Error ? error.message : 'Unknown error'
  return (
    <Container className="py-24 sm:py-32">
      <h1 className="display text-[clamp(2.5rem,9vw,7rem)]">Something went wrong</h1>
      <p className="mt-6 max-w-md text-base text-silver">An unexpected error occurred. Please try again.</p>
      {import.meta.env.DEV && <pre className="mt-6 max-w-xl overflow-x-auto rounded-card bg-charcoal p-4 text-xs text-silver">{detail}</pre>}
      <Button to={ROUTES.home} className="mt-10">Go to homepage</Button>
    </Container>
  )
}
