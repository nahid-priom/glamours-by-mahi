import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

type ShopPaginationProps = {
  page: number
  totalPages: number
  total: number
  pageSize: number
  disabled?: boolean
  onPageChange: (page: number) => void
}

export function ShopPagination({
  page,
  totalPages,
  total,
  pageSize,
  disabled,
  onPageChange,
}: ShopPaginationProps) {
  if (total <= 0 || totalPages <= 1) return null

  const from = (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)

  return (
    <nav
      aria-label="Product pagination"
      className="mt-10 flex flex-col items-center gap-3 border-t border-[var(--sf-border)] pt-8 sm:flex-row sm:justify-between"
    >
      <p className="text-sm text-[var(--sf-muted)]">
        Showing <span className="font-medium text-[var(--sf-ink)]">{from}–{to}</span> of{' '}
        <span className="font-medium text-[var(--sf-ink)]">{total}</span>
      </p>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={disabled || page <= 1}
          onClick={() => onPageChange(page - 1)}
          className={cn(
            'inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--sf-border)] bg-white px-4 text-sm font-medium text-[var(--sf-ink)]',
            'transition hover:border-[var(--sf-primary)] hover:text-[var(--sf-primary)]',
            'disabled:pointer-events-none disabled:opacity-40',
          )}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
          Previous
        </button>

        <span className="min-w-[7.5rem] text-center text-sm text-[var(--sf-muted)]">
          Page{' '}
          <span className="font-semibold text-[var(--sf-ink)]">{page}</span>
          {' / '}
          {totalPages}
        </span>

        <button
          type="button"
          disabled={disabled || page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className={cn(
            'inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--sf-border)] bg-white px-4 text-sm font-medium text-[var(--sf-ink)]',
            'transition hover:border-[var(--sf-primary)] hover:text-[var(--sf-primary)]',
            'disabled:pointer-events-none disabled:opacity-40',
          )}
        >
          Next
          <ChevronRight className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </nav>
  )
}
