import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Search, X } from 'lucide-react'
import { SelectField } from '@/components/forms/Field'
import { ProfessionalCard } from '@/components/professionals/ProfessionalCard'
import { Button } from '@/components/ui/Button'
import { Container } from '@/components/ui/Container'
import { BackendNotice, EmptyState, ErrorState, Spinner } from '@/components/ui/Feedback'
import { Pagination } from '@/components/ui/Pagination'
import { PageHeader } from '@/components/ui/PageHeader'
import { AVAILABILITY_LABELS, EXPERIENCE_FILTERS, SORT_OPTIONS } from '@/data/constants'
import { DISTRICTS } from '@/data/locations'
import { useAsync } from '@/hooks/useAsync'
import { useDebounced } from '@/hooks/useDebounced'
import { isSupabaseConfigured } from '@/lib/env'
import { listCategories } from '@/services/categories'
import { PAGE_SIZE, searchProfessionals, type ProfessionalFilters, type SortKey } from '@/services/professionals'
import type { Availability } from '@/types'

const SORTS: SortKey[] = ['newest', 'experience', 'name']

function readFilters(params: URLSearchParams): ProfessionalFilters {
  const sort = params.get('sort') as SortKey | null
  const avail = params.get('avail')
  return {
    q: params.get('q') ?? '',
    category: params.get('category') ?? '',
    district: params.get('district') ?? '',
    minExperience: Math.max(0, Number(params.get('exp')) || 0),
    availability: avail === 'available' || avail === 'busy' || avail === 'unavailable' ? (avail as Availability) : '',
    sort: sort && SORTS.includes(sort) ? sort : 'newest',
  }
}

export default function ProfessionalsPage() {
  const [params, setParams] = useSearchParams()
  const filters = useMemo(() => readFilters(params), [params])
  const page = Math.max(1, Number(params.get('page')) || 1)

  const [qInput, setQInput] = useState(filters.q)
  const debouncedQ = useDebounced(qInput)

  function update(changes: Record<string, string>) {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v); else next.delete(k)
    }
    if (!('page' in changes)) next.delete('page')
    setParams(next, { replace: true })
  }

  // Push the debounced search text into the URL, which is the single source of truth for filters.
  useEffect(() => {
    if (debouncedQ.trim() !== filters.q) update({ q: debouncedQ.trim() })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ])

  const categories = useAsync(() => (isSupabaseConfigured ? listCategories() : Promise.resolve([])), 'categories')
  const results = useAsync(
    () => (isSupabaseConfigured ? searchProfessionals(filters, page) : Promise.resolve({ items: [], total: 0 })),
    JSON.stringify([filters, page]),
  )

  const total = results.data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const activeCount = [filters.q, filters.category, filters.district, filters.minExperience, filters.availability].filter(Boolean).length

  function clearAll() {
    setQInput('')
    setParams(new URLSearchParams(), { replace: true })
  }

  return (
    <Container className="py-12 sm:py-16">
      <PageHeader
        eyebrow="Professionals"
        title="Find the right people to build with"
        description="Search verified engineers, architects and skilled tradespeople across Nepal. Only profiles that Theeka has reviewed and approved appear here."
      />

      {!isSupabaseConfigured ? (
        <div className="mt-10"><BackendNotice /></div>
      ) : (
        <>
          <form role="search" aria-label="Search professionals" onSubmit={(e) => e.preventDefault()} className="mt-10 rounded-3xl border border-graphite bg-charcoal p-5 sm:p-6">
            <div className="relative">
              <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ash" aria-hidden="true" />
              <input
                type="search" value={qInput} onChange={(e) => setQInput(e.target.value)} maxLength={80}
                placeholder="Search by name, profession, skill or area"
                aria-label="Search by name, profession, skill or area"
                className="h-12 w-full rounded-xl border border-graphite bg-void pl-11 pr-4 text-sm text-white placeholder:text-ash focus:border-white"
              />
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <SelectField label="Category" value={filters.category} onChange={(e) => update({ category: e.target.value })} placeholder="All categories"
                options={(categories.data ?? []).map((c) => ({ value: c.slug, label: c.name }))} />
              <SelectField label="Location" value={filters.district} onChange={(e) => update({ district: e.target.value })} placeholder="All districts"
                options={DISTRICTS.map((d) => ({ value: d, label: d }))} />
              <SelectField label="Experience" value={String(filters.minExperience)} onChange={(e) => update({ exp: e.target.value === '0' ? '' : e.target.value })}
                options={EXPERIENCE_FILTERS} />
              <SelectField label="Availability" value={filters.availability} onChange={(e) => update({ avail: e.target.value })} placeholder="Any availability"
                options={(Object.keys(AVAILABILITY_LABELS) as Availability[]).map((a) => ({ value: a, label: AVAILABILITY_LABELS[a] }))} />
              <SelectField label="Sort by" value={filters.sort} onChange={(e) => update({ sort: e.target.value === 'newest' ? '' : e.target.value })}
                options={SORT_OPTIONS.map((s) => ({ value: s.value, label: s.label }))} />
            </div>
            {activeCount > 0 && (
              <div className="mt-4 flex justify-end">
                <Button variant="ghost" size="sm" onClick={clearAll}><X size={14} aria-hidden="true" /> Clear filters</Button>
              </div>
            )}
          </form>

          <section aria-live="polite" className="mt-10">
            {results.loading ? (
              <Spinner label="Loading professionals…" />
            ) : results.error ? (
              <ErrorState message={results.error} onRetry={results.reload} />
            ) : results.data && results.data.items.length > 0 ? (
              <>
                <p className="mb-6 text-sm text-silver">
                  Showing {(page - 1) * PAGE_SIZE + 1}–{(page - 1) * PAGE_SIZE + results.data.items.length} of {total} {total === 1 ? 'professional' : 'professionals'}
                </p>
                <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {results.data.items.map((p) => <li key={p.id}><ProfessionalCard pro={p} /></li>)}
                </ul>
                <Pagination page={page} pageCount={pageCount} onChange={(p) => update({ page: p === 1 ? '' : String(p) })} />
              </>
            ) : (
              <EmptyState
                title={activeCount > 0 ? 'No professionals match your filters' : 'No verified professionals yet'}
                description={activeCount > 0
                  ? 'Try a different category or location, or clear the filters to see everyone.'
                  : 'Professionals appear here once Theeka has reviewed and approved their profile. Check back soon.'}
                action={activeCount > 0 ? <Button variant="outline" onClick={clearAll}>Clear filters</Button> : undefined}
              />
            )}
          </section>
        </>
      )}
    </Container>
  )
}
