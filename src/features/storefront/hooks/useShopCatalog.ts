import { LIVE_PRODUCT_QUERY } from '../lib/live-product-query'
import { useMemo } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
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
 * Placeholder data is kept only across page changes within the same filter key.
 */
export function useShopCatalogPage(
  filters: ShopCatalogFilters,
  page: number,
  options?: { enabled?: boolean },
) {
  const pageSize = filters.pageSize ?? SHOP_PAGE_SIZE
  const enabled = options?.enabled ?? true
  const safePage = Math.max(1, page)

  const filterKey = shopCatalogQueryKey(filters)

  const query = useQuery({
    queryKey: [...filterKey, safePage],
    queryFn: (): Promise<StorefrontListResult> =>
      storefrontService.getShopProducts({
        ...filters,
        page: safePage,
        pageSize,
      }),
    enabled,
    ...LIVE_PRODUCT_QUERY,
    // Keep prior page only when filters (incl. category) are unchanged — never
    // flash products from category A while category B is loading.
    placeholderData: (previousData, previousQuery) => {
      const prevKey = previousQuery?.queryKey
      if (!prevKey || !Array.isArray(prevKey) || prevKey.length < 2) return undefined
      const prevFilterKey = prevKey.slice(0, -1)
      if (prevFilterKey.length !== filterKey.length) return undefined
      for (let i = 0; i < filterKey.length; i++) {
        if (prevFilterKey[i] !== filterKey[i]) return undefined
      }
      return previousData
    },
  })

  const total = query.data?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / pageSize) || 1)
  // Caller owns gated-off UX (category resolve / not-found). Cross-category
  // placeholder is disabled above, so missing data here means a real load.
  const hasCatalogData = query.data !== undefined
  const isCatalogPending =
    Boolean(enabled) &&
    (query.isPending || (query.isFetching && !hasCatalogData))

  return {
    ...query,
    products: query.data?.products ?? [],
    total,
    page: query.data?.page ?? safePage,
    pageSize,
    totalPages,
    hasPrevPage: safePage > 1,
    hasNextPage: Boolean(query.data?.hasMore),
    /** True until a successful response for the current key is available. */
    isCatalogPending,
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
    ...LIVE_PRODUCT_QUERY,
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
