import { LIVE_PRODUCT_QUERY } from '../lib/live-product-query'
import { useMemo } from 'react'
import { useQueries } from '@tanstack/react-query'
import { storefrontService } from '../storefront.service'
import { HomeFilteredProductSection } from './HomeFilteredProductSection'
import { Skeleton } from '@/components/ui/skeleton'
import { categoryShopUrl } from '../lib/category-links'
import { usePublicStorefrontCategories } from '../hooks/usePublicStorefrontCategories'
import type { CustomHomepageSection } from '@/features/website-settings/types/homepage.types'

function SectionSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
      {Array.from({ length: 5 }).map((_, i) => (
        <Skeleton key={i} className="aspect-[3/4] rounded-2xl" />
      ))}
    </div>
  )
}

function toSlug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function HomeCustomSections({ sections }: { sections: CustomHomepageSection[] }) {
  const enabled = sections.filter(
    (s) => s.enabled && s.categoryId && s.productIds.length > 0,
  )

  // Master public categories (not navbar subset) — resolve custom section labels/links.
  const { data: publicCategories = [] } = usePublicStorefrontCategories()

  const categoryById = useMemo(() => {
    const map = new Map<string, { name: string; slug: string }>()
    for (const c of publicCategories) {
      if (!c.id) continue
      const name = c.name?.trim() || ''
      const slug = (c.slug?.trim() || (name ? toSlug(name) : '')).toLowerCase()
      if (name) map.set(c.id, { name, slug })
    }
    return map
  }, [publicCategories])

  const queries = useQueries({
    queries: enabled.map((section) => ({
      queryKey: ['storefront', 'custom-section', section.id, section.productIds],
      queryFn: () => storefrontService.getProductsByIds(section.productIds, 16),
      ...LIVE_PRODUCT_QUERY,
    })),
  })

  if (enabled.length === 0) return null

  return (
    <>
      {enabled.map((section, index) => {
        const query = queries[index]
        const products = query?.data ?? []
        const loading = query?.isPending ?? false
        const error = query?.isError ?? false
        if (!loading && !error && products.length === 0) return null

        const resolved = section.categoryId
          ? categoryById.get(section.categoryId)
          : undefined
        const categoryName =
          section.categoryName?.trim() ||
          resolved?.name ||
          section.title?.trim() ||
          'category'
        const slug =
          section.categorySlug?.trim() ||
          resolved?.slug ||
          toSlug(categoryName)
        const to = slug ? categoryShopUrl(slug) : '/shop'
        const altBg = index % 2 === 0

        return (
          <HomeFilteredProductSection
            key={section.id}
            className={
              altBg
                ? 'bg-[#FFF5F8] py-8 sm:py-10 lg:py-12'
                : 'bg-white py-8 sm:py-10 lg:py-12'
            }
            title={section.title || categoryName}
            subtitle={section.description || undefined}
            to={to}
            linkLabel={`All in ${categoryName}`}
            products={products}
            loading={loading}
            error={error}
            onRetry={() => void query?.refetch()}
            skeleton={<SectionSkeleton />}
          />
        )
      })}
    </>
  )
}
