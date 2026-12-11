import { useCallback, useEffect, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { Container } from '@/components/ui/Container'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { countUnread } from '@/services/notifications'
import { friendlyMessage } from '@/services/errors'
import { ROUTES } from '@/routes/paths'
import { cn } from '@/lib/cn'
import type { AppRole } from '@/types'

interface NavGroup { title: string; items: { label: string; to: string; end?: boolean }[] }

const GROUPS: Record<AppRole, NavGroup> = {
  customer: {
    title: 'Customer',
    items: [
      { label: 'Overview', to: ROUTES.customer.overview, end: true },
      { label: 'My requests', to: ROUTES.customer.requests },
      { label: 'Saved professionals', to: ROUTES.customer.saved },
    ],
  },
  professional: {
    title: 'Professional',
    items: [
      { label: 'Overview', to: ROUTES.professional.overview, end: true },
      { label: 'My profile', to: ROUTES.professional.profile },
      { label: 'Service requests', to: ROUTES.professional.requests },
      { label: 'Availability', to: ROUTES.professional.availability },
      { label: 'Portfolio', to: ROUTES.professional.portfolio },
      { label: 'Verification', to: ROUTES.professional.verification },
    ],
  },
  admin: {
    title: 'Admin',
    items: [
      { label: 'Overview', to: ROUTES.admin.overview, end: true },
      { label: 'Verification queue', to: ROUTES.admin.verification },
      { label: 'Professionals', to: ROUTES.admin.professionals },
      { label: 'Customers', to: ROUTES.admin.customers },
      { label: 'Requests', to: ROUTES.admin.requests },
    ],
  },
}

const ORDER: AppRole[] = ['admin', 'professional', 'customer']

export function DashboardLayout() {
  const { roles, user, profile, signOut } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [unread, setUnread] = useState(0)
  const [signingOut, setSigningOut] = useState(false)
  const userId = user?.id

  async function logout() {
    if (signingOut) return
    setSigningOut(true)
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

  const refreshUnread = useCallback(() => {
    if (userId) countUnread(userId).then(setUnread).catch(() => undefined)
  }, [userId])

  useEffect(() => {
    refreshUnread()
    const id = setInterval(refreshUnread, 60_000)
    window.addEventListener('theeka:notifications-changed', refreshUnread)
    return () => { clearInterval(id); window.removeEventListener('theeka:notifications-changed', refreshUnread) }
  }, [refreshUnread])

  const groups = ORDER.filter((r) => roles.includes(r)).map((r) => GROUPS[r])
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    cn('flex min-h-11 shrink-0 items-center justify-between gap-3 rounded-xl px-4 text-sm transition-colors',
      isActive ? 'bg-charcoal text-white' : 'text-silver hover:text-white')

  return (
    <Container className="py-8 sm:py-12">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-12">
        <aside aria-label="Dashboard navigation" className="min-w-0 lg:sticky lg:top-28 lg:self-start">
          <p className="mb-4 hidden truncate text-sm text-silver lg:block">{profile?.full_name || user?.email}</p>
          <nav className="flex gap-6 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible lg:pb-0">
            {groups.map((g) => (
              <div key={g.title} className="flex shrink-0 gap-1 lg:flex-col">
                <p className="hidden px-4 pb-1 text-[0.6875rem] font-medium uppercase tracking-[0.12em] text-ash lg:block">{g.title}</p>
                {g.items.map((item) => <NavLink key={item.to} to={item.to} end={item.end} className={linkClass}>{item.label}</NavLink>)}
              </div>
            ))}
            <div className="flex shrink-0 gap-1 lg:flex-col">
              <p className="hidden px-4 pb-1 text-[0.6875rem] font-medium uppercase tracking-[0.12em] text-ash lg:block">Account</p>
              <NavLink to={ROUTES.notifications} className={linkClass}>
                Notifications
                {unread > 0 && <span className="rounded-full bg-white px-2 py-0.5 text-[0.6875rem] font-medium text-void" aria-label={`${unread} unread`}>{unread}</span>}
              </NavLink>
              <NavLink to={ROUTES.account} className={linkClass}>Account settings</NavLink>
              <button type="button" onClick={() => void logout()} disabled={signingOut} className="flex min-h-11 shrink-0 items-center rounded-xl px-4 text-left text-sm text-silver transition-colors hover:text-white disabled:opacity-50">{signingOut ? 'Logging out…' : 'Log out'}</button>
            </div>
          </nav>
        </aside>
        <div className="min-w-0"><Outlet /></div>
      </div>
    </Container>
  )
}
