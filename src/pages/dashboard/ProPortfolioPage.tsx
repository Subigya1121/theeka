import { PortfolioManager } from '@/components/dashboard/ProfileManagers'
import { ErrorState, Spinner } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/PageHeader'
import { useMyProfessional } from '@/hooks/useMyProfessional'

export default function ProPortfolioPage() {
  const { data, loading, error, reload } = useMyProfessional()
  if (loading) return <Spinner />
  if (error) return <ErrorState message={error} onRetry={reload} />
  if (!data) return <ErrorState message="No professional profile found for this account." />
  return (
    <div>
      <PageHeader title="Portfolio" size="md" description="Show your best projects. Images become public once your profile is verified." />
      <div className="mt-8 max-w-3xl"><PortfolioManager mine={data} onChanged={reload} /></div>
    </div>
  )
}
