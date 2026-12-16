import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpDown, Grid2X2, Grid3X3, Search, SlidersHorizontal, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { StorefrontCollection, StorefrontFilters } from '../storefront.types'
import { countActiveFilters, DEFAULT_SHOP_FILTERS, formatShowingRange } from '../lib/shop-utils'
import { SHOP_COLLECTION_OPTIONS } from '../lib/shop-filter-url'
import { fetchShopFilterCategories } from '../repositories/menu-categories.repository'
import { PUBLIC_STOREFRONT_CATEGORIES_KEY } from '../hooks/usePublicStorefrontCategories'
import { FilterDrawer } from './FilterDrawer'
import { ShopFilterSelect } from './ShopFilterSelect'

export type GridViewMode = 'grid' | 'large'

interface ProductToolbarProps {
  filters: StorefrontFilters
  onChange: (filters: StorefrontFilters) => void
  total: number
  loaded: number
  page: number
  viewMode: GridViewMode
  onViewModeChange: (mode: GridViewMode) => void
  loading?: boolean
}

const SORT_OPTIONS: { value: NonNullable<StorefrontFilters['sort']>; label: string }[] = [
  { value: 'newest', label: 'Newest' },
  { value: 'popular', label: 'Popular' },
  { value: 'price-asc', label: 'Price ↑' },
  { value: 'price-desc', label: 'Price ↓' },
]

export function ProductToolbar({
  filters,
  onChange,
  total,
  loaded,
  page,
  viewMode,
  onViewModeChange,
  loading = false,
}: ProductToolbarProps) {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerFocus, setDrawerFocus] = useState<'filter' | 'sort'>('filter')
  const [searchInput, setSearchInput] = useState(filters.search ?? '')
  const { data: shopCategories = [] } = useQuery({
    queryKey: [...PUBLIC_STOREFRONT_CATEGORIES_KEY],
    queryFn: fetchShopFilterCategories,
    staleTime: 5 * 60 * 1000,
  })
  const activeCount = countActiveFilters(filters)
  const pageSize = filters.pageSize ?? 24

  const categoryOptions = useMemo(() => {
    const options: { value: string; label: string; hint?: string }[] = [
      { value: 'all', label: 'All Categories' },
    ]
    for (const cat of shopCategories) {
      options.push({ value: cat.slug, label: cat.name })
      for (const child of cat.children) {
        options.push({
          value: child.slug,
          label: child.name,
          hint: cat.name,
        })
      }
    }
    return options
  }, [shopCategories])

  useEffect(() => {
    setSearchInput(filters.search ?? '')
  }, [filters.search])

  useEffect(() => {
    const id = window.setTimeout(() => {
      const trimmed = searchInput.trim()
      if (trimmed !== (filters.search ?? '')) {
        onChange({ ...filters, search: trimmed || undefined, page: 1 })
      }
    }, 350)
    return () => window.clearTimeout(id)
  }, [searchInput]) // eslint-disable-line react-hooks/exhaustive-deps

  const clearFilters = () => onChange({ ...DEFAULT_SHOP_FILTERS })

  const openDrawer = (focus: 'filter' | 'sort') => {
    setDrawerFocus(focus)
    setDrawerOpen(true)
  }

  return (
    <>
      <div className="sticky top-[72px] z-40 -mx-4 mb-6 px-4 sm:-mx-6 sm:px-6 lg:top-[76px]">
        <div className="rounded-2xl border border-[var(--sf-border)] bg-white shadow-sm">
          {/* Desktop toolbar */}
          <div className="hidden min-h-[72px] items-center gap-3 px-4 py-3 lg:flex xl:px-5">
            <ShopFilterSelect
              label="Category"
              value={filters.category ?? 'all'}
              onChange={(v) =>
                onChange({
                  ...filters,
                  category: v,
                  page: 1,
                })
              }
              options={categoryOptions}
              searchable
              searchPlaceholder="Search categories…"
              wide
            />

            <ShopFilterSelect
              label="Collection"
              value={filters.collection ?? 'all'}
              onChange={(v) =>
                onChange({
                  ...filters,
                  collection: v === 'all' ? null : (v as StorefrontCollection),
                  page: 1,
                })
              }
              options={SHOP_COLLECTION_OPTIONS}
            />

            <ShopFilterSelect
              label="Sort"
              value={filters.sort ?? 'newest'}
              onChange={(v) =>
                onChange({ ...filters, sort: v as StorefrontFilters['sort'], page: 1 })
              }
              options={SORT_OPTIONS}
            />

            <div className="flex items-end gap-2">
              <div>
                <span className="mb-1 block text-[9px] font-semibold uppercase tracking-[0.2em] text-[var(--sf-muted)]">
                  Price
                </span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    placeholder="Min"
                    value={filters.minPrice ?? ''}
                    onChange={(e) =>
                      onChange({
                        ...filters,
                        minPrice: e.target.value ? Number(e.target.value) : undefined,
                        page: 1,
                      })
                    }
                    className="w-20 rounded-xl border border-[var(--sf-border)] px-2.5 py-2 text-xs outline-none focus:border-[var(--sf-primary)]"
                  />
                  <span className="text-[var(--sf-muted)]">–</span>
                  <input
                    type="number"
                    min={0}
                    placeholder="Max"
                    value={filters.maxPrice ?? ''}
                    onChange={(e) =>
                      onChange({
                        ...filters,
                        maxPrice: e.target.value ? Number(e.target.value) : undefined,
                        page: 1,
                      })
                    }
                    className="w-20 rounded-xl border border-[var(--sf-border)] px-2.5 py-2 text-xs outline-none focus:border-[var(--sf-primary)]"
                  />
                </div>
              </div>
            </div>

            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--sf-primary)]" />
              <input
                type="search"
                placeholder="Search products..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-full rounded-xl border border-[var(--sf-border)] bg-[#FFF9FB]/60 py-2.5 pl-10 pr-4 text-sm outline-none transition focus:border-[var(--sf-primary)] focus:bg-white"
              />
            </div>

            {activeCount > 0 && (
              <button
                type="button"
                onClick={clearFilters}
                className="flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--sf-border)] px-3 py-2 text-xs font-medium text-[var(--sf-muted)] transition hover:border-[var(--sf-primary)]/40 hover:text-[var(--sf-primary)]"
              >
                <X className="h-3.5 w-3.5" />
                Clear
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--sf-primary)] px-1 text-[10px] font-bold text-white">
                  {activeCount}
                </span>
              </button>
            )}
          </div>

          {/* Mobile toolbar */}
          <div className="flex min-h-[56px] items-center justify-between gap-2 px-3 py-2.5 lg:hidden">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => openDrawer('filter')}
                className="relative flex items-center gap-2 rounded-full border border-[var(--sf-border)] bg-[#FFF9FB] px-4 py-2 text-xs font-medium"
              >
                <SlidersHorizontal className="h-4 w-4" />
                Filter
                {activeCount > 0 && (
                  <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--sf-primary)] px-1 text-[9px] font-bold text-white">
                    {activeCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => openDrawer('sort')}
                className="flex items-center gap-2 rounded-full border border-[var(--sf-border)] bg-[#FFF9FB] px-4 py-2 text-xs font-medium"
              >
                <ArrowUpDown className="h-4 w-4" />
                Sort
              </button>
            </div>
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--sf-primary)]" />
              <input
                type="search"
                placeholder="Search..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-full rounded-full border border-[var(--sf-border)] bg-[#FFF9FB]/60 py-2 pl-8 pr-3 text-xs outline-none"
              />
            </div>
          </div>
        </div>

        {/* Results row */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[var(--sf-muted)] sm:text-sm">
            {formatShowingRange(page, pageSize, total, loaded, { loading })}
          </p>

          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-2 sm:flex">
              <ShopFilterSelect
                label="Sort"
                value={filters.sort ?? 'newest'}
                onChange={(v) =>
                  onChange({ ...filters, sort: v as StorefrontFilters['sort'], page: 1 })
                }
                options={SORT_OPTIONS}
              />
            </div>

            <div className="flex items-center rounded-full border border-[var(--sf-border)] bg-white p-1">
              <button
                type="button"
                onClick={() => onViewModeChange('grid')}
                aria-label="Grid view"
                className={cn(
                  'rounded-full p-2 transition',
                  viewMode === 'grid'
                    ? 'bg-[var(--sf-ink)] text-white'
                    : 'text-[var(--sf-muted)] hover:text-[var(--sf-ink)]',
                )}
              >
                <Grid3X3 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onViewModeChange('large')}
                aria-label="Large grid view"
                className={cn(
                  'rounded-full p-2 transition',
                  viewMode === 'large'
                    ? 'bg-[var(--sf-ink)] text-white'
                    : 'text-[var(--sf-muted)] hover:text-[var(--sf-ink)]',
                )}
              >
                <Grid2X2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <FilterDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        filters={filters}
        onChange={onChange}
        focus={drawerFocus}
        categoryOptions={categoryOptions}
      />
    </>
  )
}
