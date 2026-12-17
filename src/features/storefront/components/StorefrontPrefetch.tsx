import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { shopCatalogQueryKey } from '../hooks/useShopCatalog'
import {
  invalidateHomepageAutoRankCache,
  invalidateStorefrontCache,
  storefrontService,
} from '../storefront.service'
import { onPriceChange } from '../repositories/storefront-catalog.repository'
import { canSpeculativePrefetch } from '../lib/can-prefetch'
import { installPendingImageHydrator } from '../lib/pending-image-hydrator'
import { scheduleDeferredWork, startStorefrontCriticalPrefetch } from '../lib/critical-prefetch'

/**
 * Critical-path warm-up as soon as the storefront shell mounts. Usually the early boot
 * (main.tsx) has already started it — startStorefrontCriticalPrefetch runs once, so this
 * call then just joins the work in flight:
 * 1) Supabase preconnect + hero slides (LCP)
 * 2) Homepage bootstrap (settings + product sections)
 * 3) Category strips
 * 4) Shop page-1 only after home bootstrap settles (idle)
 */
export function StorefrontPrefetch() {
  const queryClient = useQueryClient()

  // Fill in product images that were still being signed when a list rendered.
  useEffect(() => installPendingImageHydrator(queryClient), [queryClient])

  // A discount or price just started or ended: drop what is cached and reload what is shown.
  useEffect(
    () =>
      onPriceChange(() => {
        invalidateStorefrontCache()
        invalidateHomepageAutoRankCache()
        queryClient.removeQueries({ queryKey: ['storefront'], type: 'inactive' })
        void queryClient.invalidateQueries({ queryKey: ['storefront'] })
      }),
    [queryClient],
  )

  useEffect(() => {
    let cancelled = false

    const homeReady = startStorefrontCriticalPrefetch(queryClient)

    void homeReady.finally(() => {
      if (cancelled) return
      scheduleDeferredWork(() => {
        if (cancelled || !canSpeculativePrefetch()) return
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
      })
    })

    return () => {
      cancelled = true
    }
  }, [queryClient])

  return null
}
