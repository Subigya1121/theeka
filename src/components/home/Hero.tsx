import heroTower from '@/assets/images/hero-tower.webp'
import { Button } from '@/components/ui/Button'
import { Container } from '@/components/ui/Container'
import { ROUTES } from '@/routes/paths'

const lines = ['Building', 'Spaces.', 'Creating', 'Possibilities.']

/**
 * Layout rule: the photograph lives in its own grid column (md+) or its own row (mobile),
 * so it can never cover the headline, intro copy or buttons at any screen size.
 */
export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden">
      <Container className="flex min-h-[calc(100svh-4rem)] flex-col pt-8 md:grid md:min-h-[calc(100svh-5rem)] md:grid-cols-12 md:grid-rows-[auto_1fr] md:gap-x-6 md:pt-12">
        <h1
          id="hero-title"
          className="display text-[clamp(2.25rem,14.5vw,7.5rem)] md:col-span-7 md:row-start-1 md:text-[clamp(2.25rem,8.4vw,7.5rem)]"
        >
          {lines.map((line, i) => (
            <span key={line}>
              <span className="block animate-rise" style={{ animationDelay: `${i * 90}ms` }}>
                {line}
              </span>{' '}
            </span>
          ))}
        </h1>

        <p
          className="mt-8 max-w-xs animate-rise text-sm leading-relaxed text-silver md:col-span-5 md:col-start-8 md:row-start-1 md:mt-2 md:self-start"
          style={{ animationDelay: '450ms' }}
        >
          Theeka connects customers, construction professionals and suppliers to simplify the way we build, manage and transform spaces.
        </p>

        <div
          className="mt-8 flex animate-rise flex-col gap-3 sm:flex-row md:col-span-7 md:row-start-2 md:mt-10 md:flex-wrap md:self-end md:pb-14"
          style={{ animationDelay: '560ms' }}
        >
          <Button to={ROUTES.construction} size="lg">Explore Construction</Button>
          <Button to={ROUTES.professionals} variant="outline" size="lg">Find Professionals</Button>
        </div>

        {/* Photo column: starts below the intro copy and rises from the bottom edge. */}
        <div
          data-hero-visual
          className="relative mt-10 h-[26rem] animate-rise overflow-hidden rounded-t-card border border-b-0 border-graphite md:col-span-5 md:col-start-8 md:row-span-2 md:row-start-1 md:mt-44 md:h-auto md:min-h-[22rem]"
          style={{ animationDelay: '250ms' }}
        >
          <img
            src={heroTower}
            width={1338}
            height={892}
            alt="Sculptural white high-rise tower with curved balconies and glass facade, seen from below against a blue sky"
            fetchPriority="high"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover object-[50%_0%]"
          />
        </div>
      </Container>
    </section>
  )
}
