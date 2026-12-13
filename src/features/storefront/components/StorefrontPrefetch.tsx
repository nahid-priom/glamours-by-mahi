import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { shopCatalogQueryKey } from '../hooks/useShopCatalog'
import { storefrontService } from '../storefront.service'

/**
 * Warm homepage settings + first shop page as soon as the storefront shell mounts,
 * so first navigation / refresh feels closer to POS speed.
 */
export function StorefrontPrefetch() {
  const queryClient = useQueryClient()

  useEffect(() => {
    void queryClient.prefetchQuery({
      queryKey: ['storefront', 'public-homepage'],
      queryFn: async () => {
        const { homepageService } = await import(
          '@/features/website-settings/services/homepage.service'
        )
        return homepageService.fetchPublic()
      },
      staleTime: 60_000,
    })

    const shopFilters = {
      sort: 'newest' as const,
      category: 'all' as const,
      collection: null,
      styleId: null,
      style: 'all' as const,
      pageSize: 24,
    }

    void queryClient.prefetchQuery({
      queryKey: [...shopCatalogQueryKey(shopFilters), 1],
      queryFn: () =>
        storefrontService.getShopProducts({
          ...shopFilters,
          page: 1,
          pageSize: 24,
        }),
      staleTime: 30_000,
    })
  }, [queryClient])

  return null
}
