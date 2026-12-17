import type { QueryClient } from '@tanstack/react-query'
import { heroQueryKeys } from '@/features/website-settings/hooks/useHeroSlides'
import { heroSideQueryKeys } from '@/features/website-settings/hooks/useHeroSideSettings'
import { getPublicEnvConfig } from '@/lib/env/config'
import { ensureSupabasePreconnect, preloadLcpImage } from './preload-lcp-image'
import { startHomeFeed } from './home-feed'
import {
  PUBLIC_HOME_STALE_MS,
  type HomepageSectionPublisher,
  hydrateHomepageBootstrap,
  loadHomepageBootstrap,
  prefetchHomepageShellCategories,
  seedSection,
} from './homepage-bootstrap'

const PUBLIC_HERO_STALE_MS = 5 * 60_000

const started = new WeakMap<QueryClient, Promise<void>>()

/**
 * Storefront critical-path warm-up, shared by the early boot (main.tsx, before React
 * renders) and StorefrontPrefetch (layout mount). Runs once per QueryClient; later calls
 * return the same promise, so starting it early never duplicates a request.
 *
 * Everything here is public storefront data (hero, categories, homepage settings and
 * sections). Results go into the same TanStack Query keys the pages read.
 *
 * Resolves when the homepage bootstrap has settled (success or failure).
 */
export function startStorefrontCriticalPrefetch(queryClient: QueryClient): Promise<void> {
  const existing = started.get(queryClient)
  if (existing) return existing

  try {
    ensureSupabasePreconnect(getPublicEnvConfig().supabaseUrl)
  } catch {
    // Env gate already surfaces missing config.
  }

  const onHome = typeof window !== 'undefined' && window.location.pathname === '/'
  // Before the queries below, so they read the feed instead of going to Supabase.
  startHomeFeed(
    onHome ? ['shell', 'newArrivals', 'bestSellers', 'trending', 'featured'] : ['shell'],
  )

  void queryClient.prefetchQuery({
    queryKey: ['storefront', 'public-navbar'],
    queryFn: async () => {
      const { navbarService } = await import(
        '@/features/website-settings/services/navbar.service'
      )
      return navbarService.fetchPublic()
    },
    staleTime: PUBLIC_HOME_STALE_MS,
  })

  void prefetchHomepageShellCategories(queryClient)

  // Same key + queryFn as HomePage / HomeCategoriesStrip, so they join this request
  // (and the bootstrap's own call shares it in the repository) instead of refetching.
  void queryClient.prefetchQuery({
    queryKey: ['storefront', 'public-homepage'],
    queryFn: async () => {
      const { homepageService } = await import(
        '@/features/website-settings/services/homepage.service'
      )
      return homepageService.fetchPublic()
    },
    staleTime: PUBLIC_HOME_STALE_MS,
  })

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
        isNarrow && first.mobile_image_url ? first.mobile_image_url : first.desktop_image_url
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

  const publishSection: HomepageSectionPublisher = (queryKey, products, phase) => {
    if (phase === 'final') {
      seedSection(queryClient, queryKey, products)
      return
    }
    // Pinned cards while the auto-ranked fill still loads. Never replaces real data, and
    // is stored as already-stale so a section mounting later still joins the full load
    // (shared run) instead of treating the partial list as fresh.
    if (queryClient.getQueryData(queryKey) !== undefined) return
    queryClient.setQueryData(queryKey, products, { updatedAt: 1 })
  }

  const runBootstrap = () =>
    loadHomepageBootstrap(publishSection)
      .then((payload) => {
        hydrateHomepageBootstrap(queryClient, payload)
      })
      .catch(() => {
        // Soft-fail: HomePage still fetches on mount via existing queries.
      })

  // On the Homepage the sections are the critical content. On any other entry page
  // (e.g. a direct Shop visit) they would only compete with that page's own catalog
  // request, so they warm up when the browser is idle instead.
  const homeReady = onHome
    ? runBootstrap()
    : new Promise<void>((resolve) => scheduleDeferredWork(() => void runBootstrap().finally(resolve)))

  started.set(queryClient, homeReady)
  return homeReady
}

/** Run after the browser goes idle (bounded by timeoutMs). */
export function scheduleDeferredWork(fn: () => void, timeoutMs = 3500) {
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
