import { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { Menu, X } from 'lucide-react'
import { Logo } from '@/components/common/Logo'
import { Container } from '@/components/ui/Container'
import { contactNav, primaryNav } from '@/data/navigation'
import { useAuth } from '@/context/AuthContext'
import { ROUTES } from '@/routes/paths'
import { cn } from '@/lib/cn'
import { MobileMenu } from './MobileMenu'

export function Navbar() {
  const { pathname } = useLocation()
  const { status } = useAuth()
  // "Open" only for the path it was opened on, so any navigation closes it.
  const [openFor, setOpenFor] = useState<string | null>(null)
  const open = openFor === pathname

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpenFor(null)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <header className="sticky top-0 z-40 bg-void">
      <Container className="grid h-16 grid-cols-[1fr_auto] items-center md:h-20 md:grid-cols-[1fr_auto_1fr]">
        <Logo />

        <nav aria-label="Primary" className="hidden md:block">
          <ul className="flex items-center rounded-full border border-ash px-1.5">
            {primaryNav.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.to === ROUTES.home}
                  className={({ isActive }) =>
                    cn(
                      'relative block px-4 py-2.5 text-sm transition-colors',
                      isActive ? 'text-white' : 'text-silver hover:text-white',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {item.label}
                      {isActive && <span aria-hidden="true" className="absolute inset-x-4 bottom-1.5 h-px bg-white" />}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="hidden items-center gap-6 justify-self-end md:flex">
          {status === 'authenticated' ? (
            <NavLink to={ROUTES.dashboard} className={({ isActive }) => cn('text-sm transition-colors hover:text-white', isActive ? 'text-white' : 'text-silver')}>Dashboard</NavLink>
          ) : status !== 'loading' ? (
            <NavLink to={ROUTES.login} className={({ isActive }) => cn('text-sm transition-colors hover:text-white', isActive ? 'text-white' : 'text-silver')}>Log in</NavLink>
          ) : null}
          <NavLink
            to={contactNav.to}
            className={({ isActive }) => cn('text-sm transition-colors hover:text-white', isActive ? 'text-white' : 'text-silver')}
          >
            {contactNav.label}
          </NavLink>
        </div>

        <button
          type="button"
          className="inline-flex h-11 w-11 items-center justify-center justify-self-end rounded-full border border-ash text-white transition-colors hover:bg-charcoal md:hidden"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          aria-controls="mobile-menu"
          onClick={() => setOpenFor(open ? null : pathname)}
        >
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
      </Container>

      <MobileMenu open={open} onClose={() => setOpenFor(null)} />
    </header>
  )
}
