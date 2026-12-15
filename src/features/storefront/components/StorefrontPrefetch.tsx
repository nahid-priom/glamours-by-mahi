import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { heroQueryKeys } from '@/features/website-settings/hooks/useHeroSlides'
import { heroSideQueryKeys } from '@/features/website-settings/hooks/useHeroSideSettings'
import { getPublicEnvConfig } from '@/lib/env/config'
import { shopCatalogQueryKey } from '../hooks/useShopCatalog'
import { ensureSupabasePreconnect, preloadLcpImage } from '../lib/preload-lcp-image'
import { storefrontService } from '../storefront.service'
import { canSpeculativePrefetch } from '../lib/can-prefetch'
import {
  hydrateHomepageBootstrap,
  loadHomepageBootstrap,
  prefetchHomepageShellCategories,
} from '../lib/homepage-bootstrap'

const PUBLIC_HERO_STALE_MS = 5 * 60_000

function scheduleDeferredWork(fn: () => void, timeoutMs = 3500) {
  if (typeof window === 'undefined') return
  const ric = (
    window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
    }
  ).requestIdleCallback
  if (typeof ric === 'function') {
    ric(() => fn(), { timeout: timeoutMs })
    return
  }
  window.setTimeout(fn, Math.min(timeoutMs, 2500))
}

/**
 * Critical-path warm-up as soon as the storefront shell mounts:
 * 1) Supabase preconnect + hero slides (LCP)
 * 2) Consolidated homepage bootstrap (settings + product sections)
 * 3) Category strips
 * 4) Shop page-1 only after home bootstrap settles (idle)
 */
export function StorefrontPrefetch() {
  const queryClient = useQueryClient()

  useEffect(() => {
    let cancelled = false

    try {
      ensureSupabasePreconnect(getPublicEnvConfig().supabaseUrl)
    } catch {
      // Env gate already surfaces missing config.
    }

    void prefetchHomepageShellCategories(queryClient)

    void queryClient
      .fetchQuery({
        queryKey: heroQueryKeys.publicActive,
        queryFn: async () => {
          const { heroService } = await import(
            '@/features/website-settings/services/hero.service'
          )
          return heroService.fetchActive()
        },
        staleTime: PUBLIC_HERO_STALE_MS,
      })
      .then((slides) => {
        const first = slides.find((slide) => Boolean(slide.desktop_image_url))
        if (!first) return
        const isNarrow =
          typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches
        const href =
          isNarrow && first.mobile_image_url
            ? first.mobile_image_url
            : first.desktop_image_url
        preloadLcpImage(href)
      })
      .catch(() => {
        // Soft-fail: hero UI has its own fallback frame.
      })

    void queryClient.prefetchQuery({
      queryKey: heroSideQueryKeys.public,
      queryFn: async () => {
        const { heroSideService } = await import(
          '@/features/website-settings/services/hero-side.service'
        )
        return heroSideService.fetchPublic()
      },
      staleTime: PUBLIC_HERO_STALE_MS,
    })

    const homeReady = loadHomepageBootstrap()
      .then((payload) => {
        if (cancelled) return
        hydrateHomepageBootstrap(queryClient, payload)
      })
      .catch(() => {
        // Soft-fail: HomePage still fetches on mount via existing queries.
      })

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
