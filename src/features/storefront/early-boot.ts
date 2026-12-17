import { queryClient } from '@/app/query-client'
import { startStorefrontCriticalPrefetch } from './lib/critical-prefetch'

let booted = false

function preloadRouteChunks(pathname: string) {
  // Same modules React.lazy requests later (src/app/routes) — fetching them now runs the
  // layout → page chunk chain in parallel with the data requests instead of after them.
  const ignore = () => {
    // A failed preload is retried by lazyWithRetry when the route actually renders.
  }
  void import('./StorefrontLayout').catch(ignore)
  if (pathname === '/') void import('./HomePage').catch(ignore)
  else if (pathname === '/shop') void import('./ShopPage').catch(ignore)
  else if (pathname.startsWith('/category/')) void import('./CategoryPage').catch(ignore)
  else if (pathname.startsWith('/product/')) void import('./ProductDetailsPage').catch(ignore)
}

/**
 * Starts public storefront work from main.tsx, before React's first render.
 * Only public catalog/CMS reads are started here — never cart, checkout or account data.
 */
export function startStorefrontEarlyBoot(pathname: string) {
  if (booted) return
  booted = true
  preloadRouteChunks(pathname)
  void startStorefrontCriticalPrefetch(queryClient)
}
