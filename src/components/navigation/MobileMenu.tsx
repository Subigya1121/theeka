import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { contactNav, joinActions, primaryNav, upcomingNav } from '@/data/navigation'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { friendlyMessage } from '@/services/errors'
import { ROUTES } from '@/routes/paths'
import { cn } from '@/lib/cn'

interface MobileMenuProps {
  open: boolean
  onClose(): void
}

const mainLinks = [...primaryNav, contactNav]

export function MobileMenu({ open, onClose }: MobileMenuProps) {
  const { status, signOut } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [signingOut, setSigningOut] = useState(false)
  const signedIn = status === 'authenticated'

  async function logout() {
    if (signingOut) return
    setSigningOut(true)
    onClose()
    try {
      await signOut()
      toast.success('Logged out.')
      navigate(ROUTES.home, { replace: true })
    } catch (err) {
      toast.error(friendlyMessage(err))
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <div id="mobile-menu" hidden={!open} className="fixed inset-x-0 bottom-0 top-16 overflow-y-auto bg-void md:hidden">
      <nav aria-label="Mobile" className="mx-auto flex min-h-full max-w-xl flex-col px-4 pb-10 pt-4 sm:px-6">
        <ol className="border-t border-graphite">
          {mainLinks.map((item, i) => (
            <li key={item.to} className="border-b border-graphite">
              <NavLink
                to={item.to}
                end={item.to === ROUTES.home}
                onClick={onClose}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-16 items-baseline gap-4 py-4 font-display text-3xl font-light uppercase tracking-tight transition-colors',
                    isActive ? 'text-white' : 'text-silver hover:text-white',
                  )
                }
              >
                <span aria-hidden="true" className="w-6 font-sans text-xs tracking-widest text-ash">0{i + 1}</span>
                {item.label}
              </NavLink>
            </li>
          ))}
        </ol>

        <div className="mt-8">
          <p className="text-[0.6875rem] font-medium uppercase tracking-[0.12em] text-silver">Coming soon</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {upcomingNav.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} onClick={onClose} className="inline-flex min-h-11 items-center rounded-full border border-graphite px-4 text-sm text-silver transition-colors hover:border-ash hover:text-white">
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-auto flex flex-col gap-3 pt-10">
          {signedIn ? (
            <> 
              <Button to={ROUTES.dashboard} size="lg" onClick={onClose}>Dashboard</Button>
              <Button variant="outline" size="lg" onClick={() => void logout()} disabled={signingOut}>{signingOut ? 'Logging out…' : 'Log out'}</Button>
            </>
          ) : (
            <> 
              <Button to={ROUTES.register} size="lg" onClick={onClose}>Get Started</Button>
              <Button to={ROUTES.login} variant="outline" size="lg" onClick={onClose}>Login</Button>
            </>
          )}
          <ul className="mt-2 flex flex-wrap justify-center gap-x-6 gap-y-1 text-sm text-silver">
            {joinActions.map((a) => (
              <li key={a.to}>
                <NavLink to={a.to} onClick={onClose} className="inline-flex min-h-11 items-center underline-offset-4 hover:text-white hover:underline">
                  {a.label}
                </NavLink>
              </li>
            ))}
          </ul>
          <Badge className="self-center">Phase 1 preview</Badge>
        </div>
      </nav>
    </div>
  )
}
