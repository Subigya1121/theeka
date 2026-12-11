import { Link } from 'react-router-dom'
import { Logo } from '@/components/common/Logo'
import { Container } from '@/components/ui/Container'
import { contactNav, joinActions, primaryNav, upcomingNav } from '@/data/navigation'
import { ROUTES } from '@/routes/paths'

const YEAR = new Date().getFullYear()

const linkClass = 'text-sm text-silver transition-colors hover:text-white'
const headingClass = 'text-[0.6875rem] font-medium uppercase tracking-[0.12em] text-silver'

/** Foundation footer. Legal pages, socials and contact details arrive with the full homepage. */
export function Footer() {
  return (
    <footer className="mt-auto border-t border-graphite bg-void">
      <Container className="grid gap-12 py-14 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div className="max-w-xs">
          <Logo />
          <p className="mt-5 text-sm leading-relaxed text-silver">
            Build. Connect. Manage. A connected platform for construction in Nepal, currently in early development.
          </p>
        </div>

        <nav aria-label="Footer — explore">
          <h2 className={headingClass}>Explore</h2>
          <ul className="mt-4 space-y-3">
            {[...primaryNav, contactNav].map((item) => (
              <li key={item.to}><Link to={item.to} className={linkClass}>{item.label}</Link></li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Footer — coming soon">
          <h2 className={headingClass}>Coming soon</h2>
          <ul className="mt-4 space-y-3">
            {upcomingNav.map((item) => (
              <li key={item.to}><Link to={item.to} className={linkClass}>{item.label}</Link></li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Footer — join">
          <h2 className={headingClass}>Join Theeka</h2>
          <ul className="mt-4 space-y-3">
            {joinActions.map((a) => (
              <li key={a.to}><Link to={a.to} className={linkClass}>{a.label}</Link></li>
            ))}
            <li><Link to={ROUTES.login} className={linkClass}>Login</Link></li>
          </ul>
        </nav>
      </Container>
      <div className="border-t border-graphite">
        <Container className="py-5 text-xs text-silver">© {YEAR} Theeka. All rights reserved.</Container>
      </div>
    </footer>
  )
}
