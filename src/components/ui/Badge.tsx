import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

interface BadgeProps {
  className?: string
  children: ReactNode
}

export function Badge({ className, children }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border border-ash px-2.5 py-1 text-[0.6875rem] font-medium uppercase tracking-[0.12em] text-silver',
        className,
      )}
    >
      {children}
    </span>
  )
}
