import { Link } from 'react-router-dom'
import { ArrowUpRight, MapPin } from 'lucide-react'
import { Avatar } from '@/components/common/Avatar'
import { VerificationBadge } from '@/components/common/StatusBadge'
import { AVAILABILITY_LABELS } from '@/data/constants'
import { ROUTES } from '@/routes/paths'
import type { DirectoryProfessional } from '@/types'

function locationSummary(pro: Pick<DirectoryProfessional, 'locations'>, max = 2): string {
  const districts = [...new Set(pro.locations.map((l) => l.district))]
  if (districts.length === 0) return 'Service area not listed'
  return districts.slice(0, max).join(', ') + (districts.length > max ? ` +${districts.length - max}` : '')
}

export function ProfessionalCard({ pro }: { pro: DirectoryProfessional }) {
  return (
    <Link
      to={ROUTES.professionalDetail(pro.id)}
      className="group flex h-full flex-col rounded-3xl border border-graphite bg-charcoal p-6 transition-colors hover:border-ash"
    >
      <div className="flex items-start gap-4">
        <Avatar name={pro.full_name} path={pro.avatar_path} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-display text-lg font-medium text-white">{pro.full_name}</h3>
          <p className="truncate text-sm text-silver">{pro.title ?? pro.category_name ?? 'Professional'}</p>
        </div>
        <ArrowUpRight size={20} className="shrink-0 text-ash transition-colors group-hover:text-white" aria-hidden="true" />
      </div>

      <dl className="mt-6 space-y-2 text-sm text-silver">
        <div className="flex items-center gap-2"><MapPin size={14} aria-hidden="true" /><dt className="sr-only">Service area</dt><dd>{locationSummary(pro)}</dd></div>
        <div className="flex gap-2"><dt className="text-ash">Experience</dt><dd>{pro.years_experience != null ? `${pro.years_experience} ${pro.years_experience === 1 ? 'year' : 'years'}` : '—'}</dd></div>
        <div className="flex gap-2"><dt className="text-ash">Availability</dt><dd>{AVAILABILITY_LABELS[pro.availability]}</dd></div>
      </dl>

      {pro.skills.length > 0 && (
        <ul className="mt-5 flex flex-wrap gap-2">
          {pro.skills.slice(0, 3).map((s) => (
            <li key={s} className="rounded-full border border-graphite px-3 py-1 text-xs text-silver">{s}</li>
          ))}
          {pro.skills.length > 3 && <li className="px-1 py-1 text-xs text-ash">+{pro.skills.length - 3}</li>}
        </ul>
      )}

      <div className="mt-auto pt-6"><VerificationBadge status="verified" /></div>
    </Link>
  )
}
