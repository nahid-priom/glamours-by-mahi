import { useMemo, useState } from 'react'
import { ArrowUpDown, Search } from 'lucide-react'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import type { StorefrontCollection, StorefrontFilters } from '../storefront.types'
import { DEFAULT_SHOP_FILTERS } from '../lib/shop-utils'
import { SHOP_COLLECTION_OPTIONS } from '../lib/shop-filter-url'
import type { ShopFilterOption } from './ShopFilterSelect'

interface FilterDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  filters: StorefrontFilters
  onChange: (filters: StorefrontFilters) => void
  focus?: 'filter' | 'sort'
  categoryOptions?: ShopFilterOption[]
}

const SORT_OPTIONS: { value: NonNullable<StorefrontFilters['sort']>; label: string }[] = [
  { value: 'newest', label: 'Newest' },
  { value: 'popular', label: 'Most Popular' },
  { value: 'price-asc', label: 'Price: Low to High' },
  { value: 'price-desc', label: 'Price: High to Low' },
]

export function FilterDrawer({
  open,
  onOpenChange,
  filters,
  onChange,
  focus = 'filter',
  categoryOptions = [{ value: 'all', label: 'All Categories' }],
}: FilterDrawerProps) {
  const [categoryQuery, setCategoryQuery] = useState('')
  const reset = () => onChange({ ...DEFAULT_SHOP_FILTERS, search: filters.search })

  const filteredCategories = useMemo(() => {
    const q = categoryQuery.trim().toLowerCase()
    if (!q) return categoryOptions
    return categoryOptions.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        o.value.toLowerCase().includes(q) ||
        (o.hint?.toLowerCase().includes(q) ?? false),
    )
  }, [categoryOptions, categoryQuery])

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[88vh] overflow-y-auto rounded-t-[28px] px-0 pb-8">
        <SheetHeader className="border-b border-[var(--sf-border)] px-6 pb-4">
          <SheetTitle className="font-serif text-xl">
            {focus === 'sort' ? 'Sort Products' : 'Filter & Sort'}
          </SheetTitle>
          <SheetDescription>Refine your collection</SheetDescription>
        </SheetHeader>

        <div className="space-y-6 px-6 pt-6">
          {focus !== 'sort' ? (
            <>
              <div>
                <label className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.25em] text-[var(--sf-muted)]">
                  Category
                </label>
                <div className="relative mb-2">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--sf-primary)]" />
                  <input
                    type="search"
                    value={categoryQuery}
                    onChange={(e) => setCategoryQuery(e.target.value)}
                    placeholder="Search categories…"
                    className="w-full rounded-xl border border-[var(--sf-border)] bg-[#FFF9FB] py-2.5 pl-10 pr-3 text-sm outline-none focus:border-[var(--sf-primary)]"
                  />
                </div>
                <div className="max-h-48 space-y-1.5 overflow-y-auto overscroll-contain rounded-xl border border-[var(--sf-border)] p-2">
                  {filteredCategories.map((opt) => {
                    const active = (filters.category ?? 'all') === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => onChange({ ...filters, category: opt.value, page: 1 })}
                        className={cn(
                          'flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm transition',
                          active
                            ? 'bg-[var(--sf-ink)] text-white'
                            : 'hover:bg-[#FFF5F8]',
                        )}
                      >
                        <span className="truncate">{opt.label}</span>
                        {opt.hint ? (
                          <span
                            className={cn(
                              'ml-2 shrink-0 text-[10px]',
                              active ? 'text-white/70' : 'text-[var(--sf-muted)]',
                            )}
                          >
                            {opt.hint}
                          </span>
                        ) : null}
                      </button>
                    )
                  })}
                  {filteredCategories.length === 0 ? (
                    <p className="px-2 py-3 text-xs text-[var(--sf-muted)]">No matches</p>
                  ) : null}
                </div>
              </div>

              <div>
                <label className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.25em] text-[var(--sf-muted)]">
                  Collection
                </label>
                <div className="space-y-1.5">
                  {SHOP_COLLECTION_OPTIONS.map((opt) => {
                    const current = filters.collection ?? 'all'
                    const active = current === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          onChange({
                            ...filters,
                            collection:
                              opt.value === 'all' ? null : (opt.value as StorefrontCollection),
                            page: 1,
                          })
                        }
                        className={cn(
                          'flex w-full items-center rounded-xl border px-4 py-3 text-left text-sm transition',
                          active
                            ? 'border-[var(--sf-ink)] bg-[var(--sf-ink)] text-white'
                            : 'border-[var(--sf-border)] bg-white hover:border-[var(--sf-primary)]',
                        )}
                      >
                        {opt.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <label className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.25em] text-[var(--sf-muted)]">
                  Price Range
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="number"
                    min={0}
                    placeholder="Min ৳"
                    value={filters.minPrice ?? ''}
                    onChange={(e) =>
                      onChange({
                        ...filters,
                        minPrice: e.target.value ? Number(e.target.value) : undefined,
                        page: 1,
                      })
                    }
                    className="rounded-xl border border-[var(--sf-border)] bg-[#FFF9FB] px-4 py-3 text-sm outline-none focus:border-[var(--sf-primary)]"
                  />
                  <input
                    type="number"
                    min={0}
                    placeholder="Max ৳"
                    value={filters.maxPrice ?? ''}
                    onChange={(e) =>
                      onChange({
                        ...filters,
                        maxPrice: e.target.value ? Number(e.target.value) : undefined,
                        page: 1,
                      })
                    }
                    className="rounded-xl border border-[var(--sf-border)] bg-[#FFF9FB] px-4 py-3 text-sm outline-none focus:border-[var(--sf-primary)]"
                  />
                </div>
              </div>
            </>
          ) : null}

          <div>
            <label className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.25em] text-[var(--sf-muted)]">
              Sort By
            </label>
            <div className="space-y-2">
              {SORT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChange({ ...filters, sort: opt.value, page: 1 })}
                  className={cn(
                    'flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition',
                    filters.sort === opt.value
                      ? 'border-[var(--sf-ink)] bg-[var(--sf-ink)] text-white'
                      : 'border-[var(--sf-border)] bg-white hover:border-[var(--sf-primary)]',
                  )}
                >
                  {opt.label}
                  {filters.sort === opt.value ? <ArrowUpDown className="h-4 w-4 opacity-70" /> : null}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={reset}
              className="flex-1 rounded-full border border-[var(--sf-border)] py-3 text-sm font-medium transition hover:border-[var(--sf-ink)]"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="flex-1 rounded-full bg-[var(--sf-ink)] py-3 text-sm font-medium text-white transition hover:bg-[var(--sf-primary)]"
            >
              Apply
            </button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
