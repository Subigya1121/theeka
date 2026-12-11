import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/Button'

interface PaginationProps { page: number; pageCount: number; onChange: (page: number) => void }

export function Pagination({ page, pageCount, onChange }: PaginationProps) {
  if (pageCount <= 1) return null
  return (
    <nav aria-label="Pagination" className="mt-10 flex items-center justify-center gap-4">
      <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Previous page">
        <ChevronLeft size={16} aria-hidden="true" /> Previous
      </Button>
      <span className="text-sm text-silver" aria-current="page">Page {page} of {pageCount}</span>
      <Button variant="outline" size="sm" disabled={page >= pageCount} onClick={() => onChange(page + 1)} aria-label="Next page">
        Next <ChevronRight size={16} aria-hidden="true" />
      </Button>
    </nav>
  )
}
