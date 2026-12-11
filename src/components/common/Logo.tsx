import { Link } from 'react-router-dom'
import { ROUTES } from '@/routes/paths'
import { cn } from '@/lib/cn'

interface LogoProps {
  className?: string
}

/** Interim monochrome wordmark. Swap the mark for the final logo when it exists. */
export function Logo({ className }: LogoProps) {
  return (
    <Link to={ROUTES.home} aria-label="Theeka — home" className={cn('inline-flex items-center gap-2.5', className)}>
      <svg width="28" height="28" viewBox="0 0 34 34" aria-hidden="true" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 15 17 6l12 9" />
        <path d="M10 19v9M17 15v13M24 19v9" />
      </svg>
      <span className="font-display text-base font-medium tracking-tight text-white">
        Theeka<span className="text-silver">.com</span>
      </span>
    </Link>
  )
}
