import { STOREFRONT_CATEGORIES } from '@/lib/constants'
import type { StorefrontFilters } from '../storefront.types'

export const DEFAULT_SHOP_FILTERS: StorefrontFilters = {
  sort: 'newest',
  category: 'all',
  collection: null,
  styleId: null,
  style: 'all',
  pageSize: 24,
}

export function getCategoryLabel(slug: string): string {
  return (
    STOREFRONT_CATEGORIES.find((c) => c.slug === slug)?.label ??
    slug.replace(/-/g, ' ')
  )
}

export function countActiveFilters(filters: StorefrontFilters): number {
  let count = 0
  if (filters.collection) count++
  if (filters.styleId) count++
  if (filters.category && filters.category !== 'all') count++
  if (filters.style && filters.style !== 'all') count++
  if (filters.brand?.trim()) count++
  if (filters.onSale) count++
  if (filters.minPrice !== undefined && filters.minPrice > 0) count++
  if (filters.maxPrice !== undefined) count++
  if (filters.search?.trim()) count++
  return count
}

export function formatShowingRange(
  page: number,
  pageSize: number,
  total: number,
  loaded: number,
  options?: { loading?: boolean },
): string {
  // Never show a false empty count while the catalog query is still unresolved.
  if (options?.loading) return 'Loading products…'
  if (total === 0) return 'Showing 0 products'
  const start = (page - 1) * pageSize + 1
  const end = Math.min(loaded, total)
  return `Showing ${start}-${end} of ${total} products`
}
