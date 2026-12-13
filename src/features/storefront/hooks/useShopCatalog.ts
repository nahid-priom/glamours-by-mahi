import { useMemo } from 'react'
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { storefrontService } from '../storefront.service'
import type {
  StorefrontFilters,
  StorefrontListResult,
  StorefrontProduct,
} from '../storefront.types'

export const SHOP_PAGE_SIZE = 24

export type ShopCatalogFilters = Omit<StorefrontFilters, 'page'>

export function shopCatalogQueryKey(filters: ShopCatalogFilters) {
  return [
    'storefront',
    'shop-catalog',
    filters.search?.trim() || null,
    filters.categoryId?.trim() || null,
    filters.categorySlugs?.slice().sort().join(',') || null,
    filters.category && filters.category !== 'all' ? filters.category : null,
    filters.collection ?? null,
    filters.styleId?.trim() || null,
    filters.brand?.trim() || null,
    filters.style && filters.style !== 'all' ? filters.style : null,
    filters.sort ?? 'newest',
    filters.onSale ?? false,
    filters.minPrice ?? null,
    filters.maxPrice ?? null,
    filters.pageSize ?? SHOP_PAGE_SIZE,
  ] as const
}

/**
 * Classic page pagination (Previous / Next) — one page of products at a time.
 * Uses TanStack Query + keepPreviousData like admin lists.
 */
export function useShopCatalogPage(
  filters: ShopCatalogFilters,
  page: number,
  options?: { enabled?: boolean },
) {
  const pageSize = filters.pageSize ?? SHOP_PAGE_SIZE
  const enabled = options?.enabled ?? true
  const safePage = Math.max(1, page)

  const query = useQuery({
    queryKey: [...shopCatalogQueryKey(filters), safePage],
    queryFn: (): Promise<StorefrontListResult> =>
      storefrontService.getShopProducts({
        ...filters,
        page: safePage,
        pageSize,
      }),
    enabled,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  })

  const total = query.data?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / pageSize) || 1)

  return {
    ...query,
    products: query.data?.products ?? [],
    total,
    page: query.data?.page ?? safePage,
    pageSize,
    totalPages,
    hasPrevPage: safePage > 1,
    hasNextPage: Boolean(query.data?.hasMore),
  }
}

/**
 * Infinite / load-more catalog (POS-style). Kept for callers that append pages.
 */
export function useShopCatalog(
  filters: ShopCatalogFilters,
  options?: { enabled?: boolean },
) {
  const pageSize = filters.pageSize ?? SHOP_PAGE_SIZE
  const enabled = options?.enabled ?? true

  const query = useInfiniteQuery({
    queryKey: shopCatalogQueryKey(filters),
    queryFn: ({ pageParam }): Promise<StorefrontListResult> =>
      storefrontService.getShopProducts({
        ...filters,
        page: pageParam,
        pageSize,
      }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    enabled,
    staleTime: 30_000,
  })

  const products = useMemo(() => {
    const pages = query.data?.pages ?? []
    const seen = new Set<string>()
    const merged: StorefrontProduct[] = []
    for (const page of pages) {
      for (const product of page.products) {
        if (seen.has(product.id)) continue
        seen.add(product.id)
        merged.push(product)
      }
    }
    return merged
  }, [query.data?.pages])

  const total = query.data?.pages[0]?.total ?? 0

  return {
    ...query,
    products,
    total,
    page: query.data?.pages.length ?? 1,
    pageSize,
  }
}
