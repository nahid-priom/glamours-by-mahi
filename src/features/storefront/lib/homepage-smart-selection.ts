/**
 * Unified homepage product selection: manual priority + automatic slot fill.
 * No mode switches — curated IDs always lead; auto ranking fills remaining slots.
 */

import type { StorefrontProduct } from '../storefront.types'

export type HomepageAutoRankSort =
  | 'new_arrivals'
  | 'homepage_bestselling'
  | 'trending'

export const HOMEPAGE_SECTION_LIMITS = {
  bestSelling: 10,
  newArrivals: 10,
  trending: 12,
} as const

/** Freshness / ranking windows (days) — keep in sync with RPC sort aliases. */
export const HOMEPAGE_RANK_WINDOWS = {
  newArrivalsPublishedDays: 30,
  bestSellingSalesDays: 30,
  trendingSalesDays: 7,
} as const

/**
 * Engagement tracking (views / add-to-cart) is not persisted server-side.
 * Trending uses recent net-sales momentum as the documented fallback.
 */
export const TRENDING_RANKING_SOURCE = 'sales_momentum_7d' as const
export const TRENDING_ENGAGEMENT_AVAILABLE = false

/** Only bridges warm-up and first render; these cards carry price and stock. */
const AUTO_RANK_TTL_MS = 10_000

type CacheEntry = {
  at: number
  products: StorefrontProduct[]
}

const autoRankCache = new Map<string, CacheEntry>()

export function homepageAutoRankCacheKey(
  sort: HomepageAutoRankSort,
  limit: number,
): string {
  return `${sort}:${limit}`
}

export function getCachedHomepageAutoRank(
  sort: HomepageAutoRankSort,
  limit: number,
): StorefrontProduct[] | null {
  const hit = autoRankCache.get(homepageAutoRankCacheKey(sort, limit))
  if (!hit) return null
  if (Date.now() - hit.at > AUTO_RANK_TTL_MS) {
    autoRankCache.delete(homepageAutoRankCacheKey(sort, limit))
    return null
  }
  return hit.products
}

export function setCachedHomepageAutoRank(
  sort: HomepageAutoRankSort,
  limit: number,
  products: StorefrontProduct[],
): void {
  autoRankCache.set(homepageAutoRankCacheKey(sort, limit), {
    at: Date.now(),
    products,
  })
}

export function invalidateHomepageAutoRankCache(): void {
  autoRankCache.clear()
}

/**
 * Manual eligible products first (saved order), then auto candidates
 * excluding manual IDs, up to `limit`. Never pads with unrelated products.
 */
export function mergeManualThenAuto(
  manual: StorefrontProduct[],
  automatic: StorefrontProduct[],
  limit: number,
): StorefrontProduct[] {
  const capped = Math.max(0, limit)
  if (capped === 0) return []

  const manualSlice = manual.slice(0, capped)
  if (manualSlice.length >= capped) return manualSlice

  const seen = new Set(manualSlice.map((p) => p.id))
  const fill: StorefrontProduct[] = []
  for (const product of automatic) {
    if (seen.has(product.id)) continue
    fill.push(product)
    seen.add(product.id)
    if (manualSlice.length + fill.length >= capped) break
  }
  return [...manualSlice, ...fill]
}

/** Preserve curated ID order after eligibility filtering. */
export function orderProductsByIds(
  products: StorefrontProduct[],
  orderedIds: string[],
): StorefrontProduct[] {
  const byId = new Map(products.map((p) => [p.id, p] as const))
  return orderedIds
    .map((id) => byId.get(id))
    .filter((p): p is StorefrontProduct => Boolean(p))
}
