import type { ComponentType } from 'react'
import { lazyWithRetry as lazy } from '@/lib/deployment/lazy-with-retry'

const loadStorefrontLayout = () => import('@/features/storefront/StorefrontLayout')

const LazyStorefrontLayout = lazy(() =>
  loadStorefrontLayout().then((m) => ({ default: m.StorefrontLayout })),
)

let LoadedStorefrontLayout: ComponentType | null = null

/** Called by main.tsx on storefront paths, so the real header is in the first paint. */
export function preloadStorefrontLayout(): Promise<void> {
  return loadStorefrontLayout().then((m) => {
    LoadedStorefrontLayout = m.StorefrontLayout
  })
}

export function StorefrontLayout() {
  return LoadedStorefrontLayout ? <LoadedStorefrontLayout /> : <LazyStorefrontLayout />
}

export const DashboardLayout = lazy(() =>
  import('@/layouts/DashboardLayout').then((m) => ({ default: m.DashboardLayout })),
)

export const PrintLayout = lazy(() =>
  import('@/features/print/PrintLayout').then((m) => ({ default: m.PrintLayout })),
)
