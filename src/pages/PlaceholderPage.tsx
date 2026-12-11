import { Container } from '@/components/ui/Container'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/routes/paths'

interface PlaceholderPageProps {
  title: string
  description: string
  /** Mark divisions that are planned but not launched. */
  upcoming?: boolean
}

/** Temporary page shell used until each page is built in its own step. */
export function PlaceholderPage({ title, description, upcoming = false }: PlaceholderPageProps) {
  return (
    <Container className="py-20 sm:py-28">
      <Badge>{upcoming ? 'Coming soon' : 'Page under construction'}</Badge>
      <h1 className="display mt-6 text-[clamp(2.5rem,9vw,7rem)]">{title}</h1>
      <p className="mt-6 max-w-xl text-base leading-relaxed text-silver">{description}</p>
      <Button to={ROUTES.home} variant="outline" className="mt-10">Back to home</Button>
    </Container>
  )
}
