import { Container } from '@/components/ui/Container'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/routes/paths'

export default function NotFoundPage() {
  return (
    <Container className="py-24 sm:py-32">
      <p className="text-[0.6875rem] font-medium uppercase tracking-[0.12em] text-silver">Error 404</p>
      <h1 className="display mt-6 text-[clamp(2.5rem,9vw,7rem)]">Page not found</h1>
      <p className="mt-6 max-w-md text-base text-silver">The link may be broken, or the page may have moved.</p>
      <Button to={ROUTES.home} className="mt-10">Go to homepage</Button>
    </Container>
  )
}
