import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { CollectionHero } from './components/CollectionHero'
import { ProductToolbar, type GridViewMode } from './components/ProductToolbar'
import { ProductGrid } from './components/ProductGrid'
import { RecommendedProducts } from './components/RecommendedProducts'
import { ShopPagination } from './components/ShopPagination'
import { resolveCategoryBySlug } from './repositories/menu-categories.repository'
import { useShopCatalogPage } from './hooks/useShopCatalog'
import { DEFAULT_SHOP_FILTERS } from './lib/shop-utils'
import {
  buildShopSearchParams,
  getCollectionLabel,
  parseShopFiltersFromSearchParams,
} from './lib/shop-filter-url'
import type { StorefrontFilters } from './storefront.types'

export function ShopPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [page, setPage] = useState(1)
  const [viewMode, setViewMode] = useState<GridViewMode>('grid')
  const [filters, setFilters] = useState<StorefrontFilters>(() => ({
    ...DEFAULT_SHOP_FILTERS,
    ...parseShopFiltersFromSearchParams(searchParams),
  }))

  // Direct Shop visits: warm org/fulfillment without waiting on Homepage prefetch.
  useEffect(() => {
    void import('./storefront.service').then((m) => m.warmHomepageCriticalPath())
  }, [])

  useEffect(() => {
    setFilters({
      ...DEFAULT_SHOP_FILTERS,
      ...parseShopFiltersFromSearchParams(searchParams),
    })
    setPage(1)
  }, [searchParams])

  const categorySlug =
    filters.category && filters.category !== 'all' ? filters.category : null

  const { data: resolvedCategory, isFetched: categoryFetched } = useQuery({
    queryKey: ['storefront', 'category-resolve', categorySlug],
    queryFn: () => resolveCategoryBySlug(categorySlug ?? ''),
    enabled: Boolean(categorySlug),
    staleTime: 5 * 60 * 1000,
  })

  const catalogFilters = useMemo((): Omit<StorefrontFilters, 'page'> => {
    const isParentCategory = resolvedCategory?.kind === 'category'
    return {
      ...filters,
      pageSize: filters.pageSize ?? 24,
      // Parent → own UUID (RPC SSOT). Subcategory → parent UUID to narrow RPC,
      // then slug-refine. Never pass parent filterSlugs (that forced a flaky
      // client-refine path and could drop valid HQ-sellable rows).
      categoryId: isParentCategory
        ? resolvedCategory.id
        : (resolvedCategory?.parentCategoryId ?? null),
      categorySlugs: isParentCategory ? undefined : resolvedCategory?.filterSlugs,
    }
  }, [filters, resolvedCategory])

  // Reset to page 1 when filters change (not when only page changes).
  useEffect(() => {
    setPage(1)
  }, [
    filters.category,
    filters.collection,
    filters.styleId,
    filters.sort,
    filters.style,
    filters.brand,
    filters.onSale,
    filters.minPrice,
    filters.maxPrice,
    filters.search,
    resolvedCategory?.id,
  ])

  // Wait for resolve; if slug is unknown, do not load the unfiltered shop catalog.
  const categoryReady = !categorySlug || categoryFetched
  const categoryBound = !categorySlug || Boolean(resolvedCategory)

  const {
    products,
    total,
    pageSize,
    totalPages,
    isLoading,
    isFetching,
    isCatalogPending,
  } = useShopCatalogPage(catalogFilters, page, {
    enabled: categoryReady && categoryBound,
  })

  const catalogLoading =
    isCatalogPending || (Boolean(categorySlug) && !categoryReady)

  const { data: homepageSettings } = useQuery({
    queryKey: ['storefront', 'public-homepage'],
    queryFn: async () => {
      const { homepageService } = await import(
        '@/features/website-settings/services/homepage.service'
      )
      return homepageService.fetchPublic()
    },
    staleTime: 30 * 1000,
    enabled: Boolean(filters.styleId),
  })

  const styleName = filters.styleId
    ? homepageSettings?.shopByStyles?.find((s) => s.id === filters.styleId)?.name?.trim()
    : null
  const categoryTitle =
    resolvedCategory?.name ||
    (categorySlug ? categorySlug.replace(/-/g, ' ') : null)
  const heroTitle =
    styleName ||
    (filters.collection ? getCollectionLabel(filters.collection) : null) ||
    categoryTitle ||
    getCollectionLabel(null)

  const handleFilterChange = (next: StorefrontFilters) => {
    setFilters(next)
    setPage(1)
    setSearchParams(buildShopSearchParams(next), { replace: true })
  }

  const handlePageChange = (nextPage: number) => {
    setPage(nextPage)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="min-w-0 overflow-x-hidden">
      <CollectionHero
        title={heroTitle}
        total={total}
        loaded={products.length}
        page={page}
        pageSize={pageSize}
        loading={catalogLoading}
      />

      <div className="mx-auto max-w-[1440px] px-3 sm:px-6 xl:px-8">
        <ProductToolbar
          filters={filters}
          onChange={handleFilterChange}
          total={total}
          loaded={(page - 1) * pageSize + products.length}
          page={page}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          loading={catalogLoading}
        />

        <ProductGrid
          products={products}
          loading={catalogLoading}
          viewMode={viewMode}
          onClearFilters={() => handleFilterChange(DEFAULT_SHOP_FILTERS)}
        />

        {isFetching && !isLoading ? (
          <p className="mt-6 text-center text-sm text-[#6B7280]">Updating…</p>
        ) : null}

        <ShopPagination
          page={page}
          totalPages={totalPages}
          total={total}
          pageSize={pageSize}
          disabled={isFetching}
          onPageChange={handlePageChange}
        />

        <RecommendedProducts />
      </div>
    </div>
  )
}
