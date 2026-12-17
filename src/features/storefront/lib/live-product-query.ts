/**
 * Freshness policy for on-screen product lists (price, discount, stock, availability).
 * The interval only runs while the tab is visible.
 */
export const LIVE_PRODUCT_QUERY = {
  staleTime: 30_000,
  refetchInterval: 60_000,
  refetchOnWindowFocus: 'always',
} as const
