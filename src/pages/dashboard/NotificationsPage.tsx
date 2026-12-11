import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { EmptyState, ErrorState, Spinner } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/PageHeader'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { formatDateTime } from '@/lib/format'
import { friendlyMessage } from '@/services/errors'
import { listNotifications, markAllRead, markRead } from '@/services/notifications'
import { cn } from '@/lib/cn'

const changed = () => window.dispatchEvent(new Event('theeka:notifications-changed'))

export default function NotificationsPage() {
  const { user } = useAuth()
  const toast = useToast()
  const userId = user!.id
  const { data, loading, error, reload } = useAsync(() => listNotifications(userId), userId)

  async function read(id: string) {
    try { await markRead(userId, id); changed(); reload() } catch (e) { toast.error(friendlyMessage(e)) }
  }
  async function readAll() {
    try { await markAllRead(userId); changed(); reload() } catch (e) { toast.error(friendlyMessage(e)) }
  }

  const unread = data?.filter((n) => !n.read_at).length ?? 0
  return (
    <div>
      <PageHeader title="Notifications" size="md" description="In-app updates about your requests and verification. Email and SMS alerts are not enabled."
        actions={unread > 0 ? <Button variant="outline" onClick={readAll}>Mark all as read</Button> : undefined} />
      <div className="mt-8">
        {loading ? <Spinner /> : error ? <ErrorState message={error} onRetry={reload} /> : !data || data.length === 0 ? (
          <EmptyState title="No notifications yet" description="You will see updates here when something happens on your account." />
        ) : (
          <ul className="divide-y divide-graphite rounded-3xl border border-graphite">
            {data.map((n) => (
              <li key={n.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className={cn('text-sm', n.read_at ? 'text-silver' : 'font-medium text-white')}>
                    {!n.read_at && <span className="mr-2 inline-block h-2 w-2 rounded-full bg-white align-middle" aria-label="Unread" />}
                    {n.title}
                  </p>
                  {n.body && <p className="mt-1 text-sm text-silver">{n.body}</p>}
                  <p className="mt-2 text-xs text-ash">{formatDateTime(n.created_at)}</p>
                </div>
                <div className="flex shrink-0 gap-3 text-sm">
                  {n.link && <Link to={n.link} onClick={() => { if (!n.read_at) void read(n.id) }} className="text-white underline underline-offset-4">Open</Link>}
                  {!n.read_at && <button type="button" onClick={() => void read(n.id)} className="text-silver hover:text-white">Mark read</button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
