import type { QueryClient } from '@tanstack/react-query'
import type { PublicHomepageSettings } from '@/features/website-settings/types/homepage.types'
import type { StorefrontProduct } from '../storefront.types'
import { trimProductIds, trendingIdsFromSettings } from './home-section-ids'
import {
  storefrontService,
  warmHomepageCriticalPath,
  type HomepageSectionOptions,
} from '../storefront.service'
import { fetchMenuCategories } from '../repositories/menu-categories.repository'
import { fetchShopFilterCategories } from '../repositories/menu-categories.repository'
import { PUBLIC_STOREFRONT_CATEGORIES_KEY } from '../hooks/usePublicStorefrontCategories'
import { readFeedShell } from './home-feed'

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
 * Receives each Homepage section as soon as it is ready instead of after all four:
 * 'partial' = the section's manual pins while its auto-ranked fill is still loading
 * (an exact prefix of the final list), 'final' = the finished section.
 */
export type HomepageSectionPublisher = (
  queryKey: readonly unknown[],
  products: StorefrontProduct[],
  phase: 'partial' | 'final',
) => void

/** TanStack Query keys of the Homepage sections — identical to the keys HomePage reads. */
export function homepageSectionQueryKeys(settings: PublicHomepageSettings) {
  return {
    bestSellers: ['storefront', 'best-sellers', trimProductIds(settings.bestSellingProductIds)],
    newArrivals: ['storefront', 'new-arrivals', trimProductIds(settings.newArrivalsProductIds)],
    trending: ['storefront', 'trending', trendingIdsFromSettings(settings)],
    featured: ['storefront', 'featured', trimProductIds(settings.featuredProductIds)],
  } as const
}

/**
 * Single critical-path homepage loader. Concurrent callers share one inflight promise.
 *
 * Sections read /api/storefront/home-feed when it is available, otherwise Supabase.
 */
export function loadHomepageBootstrap(
  publish?: HomepageSectionPublisher,
): Promise<HomepageBootstrapPayload> {
  if (bootstrapInflight) return bootstrapInflight
  // Successful payload is not stored here beyond this promise — QueryClient is
  // authoritative. A failure clears it so the next caller retries.
  bootstrapInflight = loadHomepageBootstrapClient(publish).catch((err) => {
    bootstrapInflight = null
    throw err
  })
  return bootstrapInflight
}

async function loadHomepageBootstrapClient(
  publish?: HomepageSectionPublisher,
): Promise<HomepageBootstrapPayload> {
  // The home feed already starts the catalog work; only without it warm Supabase directly.
  void readFeedShell().then((feed) => {
    if (!feed) void warmHomepageCriticalPath()
  })

  const { homepageService } = await import(
    '@/features/website-settings/services/homepage.service'
  )
  const settings = await homepageService.fetchPublic()

  const bestIds = trimProductIds(settings.bestSellingProductIds)
  const newIds = trimProductIds(settings.newArrivalsProductIds)
  const trendIds = trendingIdsFromSettings(settings)
  const featuredIds = trimProductIds(settings.featuredProductIds)
  const keys = homepageSectionQueryKeys(settings)

  // Each section publishes on its own — a slow auto-rank RPC in one section no longer
  // holds back the sections (or the pinned cards) that are already ready.
  const section = (
    enabled: boolean,
    queryKey: readonly unknown[],
    run: (options: HomepageSectionOptions) => Promise<StorefrontProduct[]>,
  ): Promise<StorefrontProduct[]> => {
    if (!enabled) return Promise.resolve([] as StorefrontProduct[])
    return run({ onPartial: (products) => publish?.(queryKey, products, 'partial') }).then(
      (products) => {
        publish?.(queryKey, products, 'final')
        return products
      },
    )
  }

  const [bestSellers, newArrivals, trending, featured] = await Promise.all([
    section(settings.bestSellingEnabled !== false, keys.bestSellers, (o) =>
      storefrontService.getBestSellers(10, bestIds, o),
    ),
    section(settings.newArrivalsEnabled !== false, keys.newArrivals, (o) =>
      storefrontService.getNewArrivals(10, newIds, o),
    ),
    section(settings.trendingEnabled !== false, keys.trending, (o) =>
      storefrontService.getTrending(12, trendIds, o),
    ),
    section(settings.featuredEnabled !== false, keys.featured, () =>
      storefrontService.getFeatured(4, featuredIds),
    ),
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

/**
 * Write a finished section unless the page's own query already holds it: that copy may
 * have images and ratings filled in, which a second write would turn back into placeholders.
 * Partial (pins-only) data is stored with updatedAt 1 and is always replaced.
 */
export function seedSection(
  queryClient: QueryClient,
  queryKey: readonly unknown[],
  products: StorefrontProduct[],
): void {
  const state = queryClient.getQueryState(queryKey)
  if (state?.data !== undefined && state.dataUpdatedAt > 1) return
  queryClient.setQueryData(queryKey, products)
}

/** Seed TanStack Query so HomePage / badges / prefetch do not refetch immediately. */
export function hydrateHomepageBootstrap(
  queryClient: QueryClient,
  payload: HomepageBootstrapPayload,
): void {
  const { settings } = payload
  const keys = homepageSectionQueryKeys(settings)

  queryClient.setQueryData(['storefront', 'public-homepage'], settings)

  if (settings.bestSellingEnabled !== false) {
    seedSection(queryClient, keys.bestSellers, payload.bestSellers)
  }
  if (settings.newArrivalsEnabled !== false) {
    seedSection(queryClient, keys.newArrivals, payload.newArrivals)
  }
  if (settings.trendingEnabled !== false) {
    seedSection(queryClient, keys.trending, payload.trending)
  }
  if (settings.featuredEnabled !== false) {
    seedSection(queryClient, keys.featured, payload.featured)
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
