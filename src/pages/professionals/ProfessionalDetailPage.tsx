import { Link, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Avatar } from '@/components/common/Avatar'
import { VerificationBadge } from '@/components/common/StatusBadge'
import { SaveButton } from '@/components/professionals/SaveButton'
import { Button } from '@/components/ui/Button'
import { Container } from '@/components/ui/Container'
import { BackendNotice, EmptyState, ErrorState, Spinner } from '@/components/ui/Feedback'
import { AVAILABILITY_LABELS, WEEKDAYS } from '@/data/constants'
import { useAsync } from '@/hooks/useAsync'
import { hm } from '@/lib/format'
import { isSupabaseConfigured } from '@/lib/env'
import { getProfessional, getPublicAvailability, getPublicPortfolio } from '@/services/professionals'
import { publicUrl } from '@/services/storage'
import { ROUTES } from '@/routes/paths'

export default function ProfessionalDetailPage() {
  const { id = '' } = useParams()
  const { data, loading, error, reload } = useAsync(async () => {
    if (!isSupabaseConfigured) return null
    const pro = await getProfessional(id)
    if (!pro) return { pro: null, portfolio: [], slots: [] }
    const [portfolio, slots] = await Promise.all([getPublicPortfolio(id), getPublicAvailability(id)])
    return { pro, portfolio, slots }
  }, id)

  const back = (
    <Link to={ROUTES.professionals} className="inline-flex items-center gap-2 text-sm text-silver hover:text-white">
      <ArrowLeft size={16} aria-hidden="true" /> All professionals
    </Link>
  )

  if (!isSupabaseConfigured) return <Container className="py-12"><BackendNotice /></Container>
  if (loading) return <Container className="py-12"><Spinner label="Loading profile…" /></Container>
  if (error) return <Container className="py-12">{back}<div className="mt-8"><ErrorState message={error} onRetry={reload} /></div></Container>
  if (!data?.pro) {
    return (
      <Container className="py-12">
        {back}
        <div className="mt-8">
          <EmptyState title="Professional not found" description="This profile does not exist, or it is not currently public." action={<Button to={ROUTES.professionals} variant="outline">Browse professionals</Button>} />
        </div>
      </Container>
    )
  }

  const { pro, portfolio, slots } = data
  const districts = [...new Set(pro.locations.map((l) => l.district))]

  return (
    <Container className="py-12 sm:py-16">
      {back}
      <header className="mt-8 flex flex-col gap-6 md:flex-row md:items-center">
        <Avatar name={pro.full_name} path={pro.avatar_path} className="h-24 w-24 text-2xl" />
        <div className="flex-1">
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <VerificationBadge status="verified" />
            {pro.category_name && <span className="text-xs uppercase tracking-[0.12em] text-silver">{pro.category_name}</span>}
          </div>
          <h1 className="display text-[clamp(2rem,6vw,4.5rem)]">{pro.full_name}</h1>
          {pro.title && <p className="mt-2 text-lg text-silver">{pro.title}</p>}
        </div>
        <div className="flex flex-wrap gap-3">
          <Button to={ROUTES.requestServiceFor(pro.id)} size="lg">Request a service</Button>
          <SaveButton professionalId={pro.id} />
        </div>
      </header>

      <div className="mt-14 grid gap-12 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-14">
          <section aria-labelledby="about">
            <h2 id="about" className="text-xs font-medium uppercase tracking-[0.12em] text-silver">About</h2>
            <p className="mt-4 max-w-2xl whitespace-pre-line text-base leading-relaxed text-white">{pro.bio ?? 'No introduction added yet.'}</p>
            {pro.service_description && (
              <p className="mt-6 max-w-2xl whitespace-pre-line text-sm leading-relaxed text-silver">{pro.service_description}</p>
            )}
          </section>

          <section aria-labelledby="skills">
            <h2 id="skills" className="text-xs font-medium uppercase tracking-[0.12em] text-silver">Skills and expertise</h2>
            {pro.skills.length > 0 ? (
              <ul className="mt-4 flex flex-wrap gap-2">
                {pro.skills.map((s) => <li key={s} className="rounded-full border border-graphite px-4 py-2 text-sm text-white">{s}</li>)}
              </ul>
            ) : <p className="mt-4 text-sm text-silver">No skills listed.</p>}
          </section>

          <section aria-labelledby="experience">
            <h2 id="experience" className="text-xs font-medium uppercase tracking-[0.12em] text-silver">Experience</h2>
            <p className="display mt-4 text-[clamp(2.5rem,6vw,4rem)]">{pro.years_experience ?? '—'}<span className="ml-3 text-base normal-case tracking-normal text-silver">{pro.years_experience === 1 ? 'year' : 'years'} in the field</span></p>
          </section>

          <section aria-labelledby="portfolio">
            <h2 id="portfolio" className="text-xs font-medium uppercase tracking-[0.12em] text-silver">Portfolio</h2>
            {portfolio.length > 0 ? (
              <ul className="mt-4 grid gap-5 sm:grid-cols-2">
                {portfolio.map((item) => (
                  <li key={item.id}>
                    <figure>
                      <img src={publicUrl('portfolio', item.image_path) ?? ''} alt={item.title} loading="lazy" className="aspect-[4/3] w-full rounded-2xl border border-graphite object-cover" />
                      <figcaption className="mt-3">
                        <p className="text-sm font-medium text-white">{item.title}</p>
                        {item.description && <p className="mt-1 text-sm text-silver">{item.description}</p>}
                      </figcaption>
                    </figure>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-4 text-sm text-silver">No portfolio projects added yet.</p>}
          </section>
        </div>

        <aside className="space-y-8 lg:sticky lg:top-28 lg:self-start">
          <section aria-labelledby="areas" className="rounded-3xl border border-graphite bg-charcoal p-6">
            <h2 id="areas" className="text-xs font-medium uppercase tracking-[0.12em] text-silver">Service areas</h2>
            <ul className="mt-4 space-y-2 text-sm text-white">
              {districts.length === 0 && <li className="text-silver">Not listed</li>}
              {districts.map((d) => {
                const areas = pro.locations.filter((l) => l.district === d && l.area).map((l) => l.area)
                return <li key={d}>{d}{areas.length > 0 && <span className="text-silver"> — {areas.join(', ')}</span>}</li>
              })}
            </ul>
          </section>

          <section aria-labelledby="availability" className="rounded-3xl border border-graphite bg-charcoal p-6">
            <h2 id="availability" className="text-xs font-medium uppercase tracking-[0.12em] text-silver">Availability</h2>
            <p className="mt-4 text-sm text-white">{AVAILABILITY_LABELS[pro.availability]}</p>
            {slots.length > 0 && (
              <ul className="mt-4 space-y-1 text-sm text-silver">
                {slots.map((s) => <li key={s.id}>{WEEKDAYS[s.day_of_week]} · {hm(s.start_time)}–{hm(s.end_time)}</li>)}
              </ul>
            )}
          </section>

          <section aria-labelledby="languages" className="rounded-3xl border border-graphite bg-charcoal p-6">
            <h2 id="languages" className="text-xs font-medium uppercase tracking-[0.12em] text-silver">Languages</h2>
            <p className="mt-4 text-sm text-white">{pro.languages.length > 0 ? pro.languages.join(', ') : 'Not listed'}</p>
          </section>

          <p className="text-xs leading-relaxed text-silver">
            Sending a request does not confirm a booking. The professional must accept it first.
          </p>
        </aside>
      </div>
    </Container>
  )
}
