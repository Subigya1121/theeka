import type { ReactNode } from 'react'
import { Container } from '@/components/ui/Container'
import { BackendNotice } from '@/components/ui/Feedback'
import { isSupabaseConfigured } from '@/lib/env'

interface AuthShellProps {
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
}

export function AuthShell({ title, description, children, footer }: AuthShellProps) {
  return (
    <Container className="py-12 sm:py-20">
      <div className="mx-auto max-w-md">
        <h1 className="display text-[clamp(2.25rem,7vw,3.75rem)]">{title}</h1>
        {description && <p className="mt-4 text-sm leading-relaxed text-silver">{description}</p>}
        <div className="mt-8">
          {!isSupabaseConfigured && <div className="mb-6"><BackendNotice /></div>}
          <div className="rounded-3xl border border-graphite bg-charcoal p-6 sm:p-8">{children}</div>
        </div>
        {footer && <div className="mt-6 text-center text-sm text-silver">{footer}</div>}
      </div>
    </Container>
  )
}
