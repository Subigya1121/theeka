import { initials } from '@/lib/format'
import { publicUrl } from '@/services/storage'
import { cn } from '@/lib/cn'

interface AvatarProps { name: string; path?: string | null; className?: string }

export function Avatar({ name, path, className }: AvatarProps) {
  const url = publicUrl('avatars', path)
  return url ? (
    <img src={url} alt={name} loading="lazy" className={cn('h-14 w-14 rounded-full border border-graphite object-cover', className)} />
  ) : (
    <span
      aria-label={name} role="img"
      className={cn('flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-graphite bg-charcoal font-display text-base font-light text-white', className)}
    >
      {initials(name)}
    </span>
  )
}
