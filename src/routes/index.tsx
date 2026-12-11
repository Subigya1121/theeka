import type { ComponentType } from 'react'
import { createBrowserRouter, type RouteObject } from 'react-router-dom'
import { ProtectedRoute } from '@/components/common/ProtectedRoute'
import { DashboardLayout } from '@/components/dashboard/DashboardLayout'
import { MainLayout } from '@/layouts/MainLayout'
import RouteErrorPage from '@/pages/RouteErrorPage'
import { ROUTES } from './paths'

type Loader = () => Promise<{ default: ComponentType }>

/** Route-level code splitting: each page gets its own chunk. */
const page = (load: Loader): Pick<RouteObject, 'lazy'> => ({
  lazy: async () => ({ Component: (await load()).default }),
})

const placeholder = (title: string, description: string, upcoming = false): Pick<RouteObject, 'lazy'> =>
  page(async () => {
    const { PlaceholderPage } = await import('@/pages/PlaceholderPage')
    return { default: () => <PlaceholderPage title={title} description={description} upcoming={upcoming} /> }
  })

const adminLists = (pick: 'AdminProfessionalsPage' | 'AdminCustomersPage' | 'AdminRequestsPage'): Pick<RouteObject, 'lazy'> =>
  page(async () => ({ default: (await import('@/pages/dashboard/AdminListsPages'))[pick] }))

export const router = createBrowserRouter([
  {
    element: <MainLayout />,
    errorElement: <RouteErrorPage />,
    hydrateFallbackElement: <div role="status" aria-label="Loading" className="min-h-dvh bg-void" />,
    children: [
      { index: true, ...page(() => import('@/pages/HomePage')) },
      { path: ROUTES.construction, ...placeholder('Construction', 'Complete construction, renovation and maintenance services.') },
      { path: ROUTES.professionals, ...page(() => import('@/pages/professionals/ProfessionalsPage')) },
      { path: '/professionals/:id', ...page(() => import('@/pages/professionals/ProfessionalDetailPage')) },
      { path: ROUTES.materials, ...placeholder('Materials', 'A future marketplace for construction materials and local suppliers.', true) },
      { path: ROUTES.equipment, ...placeholder('Equipment', 'Future equipment rental from trusted providers.', true) },
      { path: ROUTES.realEstate, ...placeholder('Real Estate', 'Land, houses, apartments and rentals — planned for a later phase.', true) },
      { path: ROUTES.about, ...placeholder('About Theeka', 'Our mission, vision and the problems we aim to solve.') },
      { path: ROUTES.contact, ...placeholder('Contact', 'Get in touch with the Theeka team.') },

      { path: ROUTES.login, ...page(() => import('@/pages/auth/LoginPage')) },
      { path: ROUTES.register, ...page(() => import('@/pages/auth/RegisterPage')) },
      { path: ROUTES.forgotPassword, ...page(() => import('@/pages/auth/ForgotPasswordPage')) },
      { path: ROUTES.resetPassword, ...page(() => import('@/pages/auth/ResetPasswordPage')) },

      {
        element: <ProtectedRoute />,
        children: [
          { path: ROUTES.requestService, ...page(() => import('@/pages/professionals/RequestServicePage')) },
          {
            path: ROUTES.dashboard,
            element: <DashboardLayout />,
            children: [
              { index: true, ...page(() => import('@/pages/dashboard/DashboardRedirect')) },
              { path: ROUTES.notifications, ...page(() => import('@/pages/dashboard/NotificationsPage')) },
              { path: ROUTES.account, ...page(() => import('@/pages/dashboard/AccountPage')) },
              {
                element: <ProtectedRoute roles={['customer']} />,
                children: [
                  { path: ROUTES.customer.overview, ...page(() => import('@/pages/dashboard/CustomerOverviewPage')) },
                  { path: ROUTES.customer.requests, ...page(() => import('@/pages/dashboard/CustomerRequestsPage')) },
                  { path: ROUTES.customer.saved, ...page(() => import('@/pages/dashboard/CustomerSavedPage')) },
                ],
              },
              {
                element: <ProtectedRoute roles={['professional']} />,
                children: [
                  { path: ROUTES.professional.overview, ...page(() => import('@/pages/dashboard/ProOverviewPage')) },
                  { path: ROUTES.professional.profile, ...page(() => import('@/pages/dashboard/ProfileWizardPage')) },
                  { path: ROUTES.professional.requests, ...page(() => import('@/pages/dashboard/ProRequestsPage')) },
                  { path: ROUTES.professional.availability, ...page(() => import('@/pages/dashboard/ProAvailabilityPage')) },
                  { path: ROUTES.professional.portfolio, ...page(() => import('@/pages/dashboard/ProPortfolioPage')) },
                  { path: ROUTES.professional.verification, ...page(() => import('@/pages/dashboard/ProVerificationPage')) },
                ],
              },
              {
                element: <ProtectedRoute roles={['admin']} />,
                children: [
                  { path: ROUTES.admin.overview, ...page(() => import('@/pages/dashboard/AdminOverviewPage')) },
                  { path: ROUTES.admin.verification, ...page(() => import('@/pages/dashboard/AdminVerificationPage')) },
                  { path: ROUTES.admin.professionals, ...adminLists('AdminProfessionalsPage') },
                  { path: ROUTES.admin.customers, ...adminLists('AdminCustomersPage') },
                  { path: ROUTES.admin.requests, ...adminLists('AdminRequestsPage') },
                ],
              },
            ],
          },
        ],
      },
      { path: '*', ...page(() => import('@/pages/NotFoundPage')) },
    ],
  },
])
