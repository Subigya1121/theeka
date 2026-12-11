import type { ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/cn'

export function Spinner({ label = 'Loading…', className }: { label?: string; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={cn('flex items-center justify-center gap-3 py-16 text-sm text-silver', className)}>
      <Loader2 className="animate-spin" size={18} aria-hidden="true" />
      {label}
    </div>
  )
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="rounded-3xl border border-dashed border-graphite px-6 py-14 text-center">
      <h3 className="font-display text-xl font-light uppercase tracking-tight text-white">{title}</h3>
      {description && <p className="mx-auto mt-3 max-w-md text-sm text-silver">{description}</p>}
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-3xl border border-white px-6 py-12 text-center">
      <h3 className="font-display text-xl font-light uppercase tracking-tight text-white">Something went wrong</h3>
      <p className="mx-auto mt-3 max-w-md text-sm text-silver">{message}</p>
      {onRetry && <div className="mt-6 flex justify-center"><Button variant="outline" onClick={onRetry}>Try again</Button></div>}
    </div>
  )
}

type Tone = 'info' | 'error' | 'success'

export function Notice({ tone = 'info', title, children }: { tone?: Tone; title?: string; children: ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn('rounded-2xl border p-4 text-sm', tone === 'error' ? 'border-white bg-charcoal' : 'border-graphite bg-charcoal')}
    >
      {title && <p className="font-medium text-white">{title}</p>}
      <div className={cn('text-silver', title && 'mt-1')}>{children}</div>
    </div>
  )
}

export function BackendNotice() {
  return (
    <Notice title="Backend not connected">
      This page needs Supabase. Copy <code className="text-white">.env.example</code> to <code className="text-white">.env.local</code>,
      add your project URL and publishable key, then restart the dev server.
    </Notice>
  )
}
