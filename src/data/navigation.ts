import { ROUTES } from '@/routes/paths'

export type ServiceStatus = 'live' | 'upcoming'

export interface NavItem {
  label: string
  to: string
  status: ServiceStatus
}

/** Shown in the header pill. */
export const primaryNav: NavItem[] = [
  { label: 'Home', to: ROUTES.home, status: 'live' },
  { label: 'Construction', to: ROUTES.construction, status: 'live' },
  { label: 'Professionals', to: ROUTES.professionals, status: 'live' },
  { label: 'About', to: ROUTES.about, status: 'live' },
]

export const contactNav: NavItem = { label: 'Contact Us', to: ROUTES.contact, status: 'live' }

/** Planned divisions. Always labelled "Coming soon", never presented as operational. */
export const upcomingNav: NavItem[] = [
  { label: 'Materials', to: ROUTES.materials, status: 'upcoming' },
  { label: 'Equipment', to: ROUTES.equipment, status: 'upcoming' },
  { label: 'Real Estate', to: ROUTES.realEstate, status: 'upcoming' },
]

export const joinActions = [
  { label: 'Join as Professional', to: ROUTES.registerAs('professional') },
  { label: 'Become a Supplier', to: ROUTES.registerAs('supplier') },
]
