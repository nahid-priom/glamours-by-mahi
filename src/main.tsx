import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RootErrorBoundary } from '@/components/errors/RootErrorBoundary'
import { getPublicEnvIssues } from '@/lib/env/config'
import { App } from './app/App'
import { preloadStorefrontLayout } from './app/routes/lazy-layouts'
import { STOREFRONT_PATH } from './lib/deployment/storefront-path'
import './index.css'

if ('scrollRestoration' in window.history) {
  window.history.scrollRestoration = 'manual'
}

// Public storefront: start data and route chunks now, in parallel with loading the layout
// (which holds the header). ERP/POS/admin paths load neither.
const isStorefront = STOREFRONT_PATH.test(window.location.pathname)
if (isStorefront && getPublicEnvIssues().length === 0) {
  void import('@/features/storefront/early-boot')
    .then((m) => m.startStorefrontEarlyBoot(window.location.pathname))
    .catch(() => {
      // Non-critical: StorefrontPrefetch starts the same work when the layout mounts.
    })
}
const layoutReady =
  isStorefront && getPublicEnvIssues().length === 0
    ? preloadStorefrontLayout().catch(() => {
        // The route's lazy import retries.
      })
    : Promise.resolve()

void layoutReady.then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <RootErrorBoundary>
        <App />
      </RootErrorBoundary>
    </StrictMode>,
  )
})
