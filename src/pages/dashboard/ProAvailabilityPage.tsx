import { AvailabilityManager } from '@/components/dashboard/ProfileManagers'
import { ErrorState, Spinner } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/PageHeader'
import { useMyProfessional } from '@/hooks/useMyProfessional'

export default function ProAvailabilityPage() {
  const { data, loading, error, reload } = useMyProfessional()
  if (loading) return <Spinner />
  if (error) return <ErrorState message={error} onRetry={reload} />
  if (!data) return <ErrorState message="No professional profile found for this account." />
  return (
    <div>
      <PageHeader title="Availability" size="md" description="Tell customers when you can take on work." />
      <div className="mt-8 max-w-2xl"><AvailabilityManager mine={data} onChanged={reload} /></div>
    </div>
  )
}
