import type { QueryClient } from '@tanstack/react-query'
import type { PublicHomepageSettings } from '@/features/website-settings/types/homepage.types'
import type { StorefrontProduct } from '../storefront.types'
import { trimProductIds, trendingIdsFromSettings } from './home-section-ids'
import { storefrontService, warmHomepageCriticalPath } from '../storefront.service'
import { fetchMenuCategories } from '../repositories/menu-categories.repository'
import { fetchShopFilterCategories } from '../repositories/menu-categories.repository'
import { PUBLIC_STOREFRONT_CATEGORIES_KEY } from '../hooks/usePublicStorefrontCategories'

export type HomepageBootstrapPayload = {
  settings: PublicHomepageSettings
  bestSellers: StorefrontProduct[]
  newArrivals: StorefrontProduct[]
  trending: StorefrontProduct[]
  featured: StorefrontProduct[]
  source: 'client' | 'edge'
  asOf: string
}

const HOME_PRODUCT_STALE_MS = 60_000
const PUBLIC_HOME_STALE_MS = 5 * 60_000

let bootstrapInflight: Promise<HomepageBootstrapPayload> | null = null

/**
 * Single critical-path homepage loader. Concurrent callers share one inflight promise.
 * Prefers same-origin edge cache when available; falls back to existing client services.
 */
export function loadHomepageBootstrap(): Promise<HomepageBootstrapPayload> {
  if (bootstrapInflight) return bootstrapInflight
  bootstrapInflight = (async () => {
    try {
      const edge = await tryEdgeBootstrap()
      if (edge) return edge
      return await loadHomepageBootstrapClient()
    } finally {
      // Keep resolved value via TanStack cache; allow retry after failure only.
      // Successful payload is not stored here — QueryClient is authoritative.
    }
  })().catch((err) => {
    bootstrapInflight = null
    throw err
  })
  return bootstrapInflight
}

async function tryEdgeBootstrap(): Promise<HomepageBootstrapPayload | null> {
  if (typeof window === 'undefined') return null
  try {
    const res = await fetch('/api/storefront/homepage-bootstrap', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      credentials: 'omit',
    })
    if (!res.ok) return null
    const json = (await res.json()) as {
      ok?: boolean
      useClient?: boolean
      settings?: PublicHomepageSettings
      bestSellers?: StorefrontProduct[]
      newArrivals?: StorefrontProduct[]
      trending?: StorefrontProduct[]
      featured?: StorefrontProduct[]
      asOf?: string
    }
    // Edge may signal that it only warmed CDN metadata — client remains authoritative.
    if (json.useClient || !json.settings) return null
    if (!Array.isArray(json.bestSellers)) return null
    return {
      settings: json.settings,
      bestSellers: json.bestSellers ?? [],
      newArrivals: json.newArrivals ?? [],
      trending: json.trending ?? [],
      featured: json.featured ?? [],
      source: 'edge',
      asOf: json.asOf ?? new Date().toISOString(),
    }
  } catch {
    return null
  }
}

async function loadHomepageBootstrapClient(): Promise<HomepageBootstrapPayload> {
  void warmHomepageCriticalPath()

  const { homepageService } = await import(
    '@/features/website-settings/services/homepage.service'
  )
  const settings = await homepageService.fetchPublic()

  const bestIds = trimProductIds(settings.bestSellingProductIds)
  const newIds = trimProductIds(settings.newArrivalsProductIds)
  const trendIds = trendingIdsFromSettings(settings)
  const featuredIds = trimProductIds(settings.featuredProductIds)

  const [bestSellers, newArrivals, trending, featured] = await Promise.all([
    settings.bestSellingEnabled !== false
      ? storefrontService.getBestSellers(10, bestIds)
      : Promise.resolve([] as StorefrontProduct[]),
    settings.newArrivalsEnabled !== false
      ? storefrontService.getNewArrivals(10, newIds)
      : Promise.resolve([] as StorefrontProduct[]),
    settings.trendingEnabled !== false
      ? storefrontService.getTrending(12, trendIds)
      : Promise.resolve([] as StorefrontProduct[]),
    settings.featuredEnabled !== false
      ? storefrontService.getFeatured(4, featuredIds)
      : Promise.resolve([] as StorefrontProduct[]),
  ])

  return {
    settings,
    bestSellers,
    newArrivals,
    trending,
    featured,
    source: 'client',
    asOf: new Date().toISOString(),
  }
}

/** Seed TanStack Query so HomePage / badges / prefetch do not refetch immediately. */
export function hydrateHomepageBootstrap(
  queryClient: QueryClient,
  payload: HomepageBootstrapPayload,
): void {
  const { settings } = payload
  const bestIds = trimProductIds(settings.bestSellingProductIds)
  const newIds = trimProductIds(settings.newArrivalsProductIds)
  const trendIds = trendingIdsFromSettings(settings)
  const featuredIds = trimProductIds(settings.featuredProductIds)

  queryClient.setQueryData(['storefront', 'public-homepage'], settings)

  if (settings.bestSellingEnabled !== false) {
    queryClient.setQueryData(['storefront', 'best-sellers', bestIds], payload.bestSellers)
  }
  if (settings.newArrivalsEnabled !== false) {
    queryClient.setQueryData(['storefront', 'new-arrivals', newIds], payload.newArrivals)
  }
  if (settings.trendingEnabled !== false) {
    queryClient.setQueryData(['storefront', 'trending', trendIds], payload.trending)
  }
  if (settings.featuredEnabled !== false) {
    queryClient.setQueryData(['storefront', 'featured', featuredIds], payload.featured)
  }
}

export async function prefetchHomepageShellCategories(queryClient: QueryClient): Promise<void> {
  await Promise.allSettled([
    queryClient.prefetchQuery({
      queryKey: ['storefront', 'menu-categories'],
      queryFn: fetchMenuCategories,
      staleTime: PUBLIC_HOME_STALE_MS,
      gcTime: 30 * 60_000,
    }),
    queryClient.prefetchQuery({
      queryKey: [...PUBLIC_STOREFRONT_CATEGORIES_KEY],
      queryFn: fetchShopFilterCategories,
      staleTime: PUBLIC_HOME_STALE_MS,
      gcTime: 30 * 60_000,
    }),
  ])
}

export { HOME_PRODUCT_STALE_MS, PUBLIC_HOME_STALE_MS }
