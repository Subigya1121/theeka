import type { ReactNode } from 'react'
import { Badge } from '@/components/ui/Badge'

interface PageHeaderProps {
  eyebrow?: string
  title: string
  description?: string
  actions?: ReactNode
  size?: 'lg' | 'md'
}

export function PageHeader({ eyebrow, title, description, actions, size = 'lg' }: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
      <div className="max-w-3xl">
        {eyebrow && <Badge>{eyebrow}</Badge>}
        <h1 className={`display ${eyebrow ? 'mt-5' : ''} ${size === 'lg' ? 'text-[clamp(2.25rem,8vw,6rem)]' : 'text-[clamp(1.75rem,4.5vw,3rem)]'}`}>{title}</h1>
        {description && <p className="mt-4 max-w-xl text-sm leading-relaxed text-silver">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </header>
  )
}
