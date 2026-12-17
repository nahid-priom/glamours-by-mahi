import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RootErrorBoundary } from '@/components/errors/RootErrorBoundary'
import { getPublicEnvIssues } from '@/lib/env/config'
import { App } from './app/App'
import './index.css'

if ('scrollRestoration' in window.history) {
  window.history.scrollRestoration = 'manual'
}

// Public storefront browsing pages: start their data + route chunks now, in parallel with
// React's first render, instead of after the lazy layout has mounted. ERP/POS/admin paths
// never load this module.
const STOREFRONT_BROWSE_PATH = /^\/(?:$|shop$|category\/|product\/|search$|beauty-guides)/
if (STOREFRONT_BROWSE_PATH.test(window.location.pathname) && getPublicEnvIssues().length === 0) {
  void import('@/features/storefront/early-boot')
    .then((m) => m.startStorefrontEarlyBoot(window.location.pathname))
    .catch(() => {
      // Non-critical: StorefrontPrefetch starts the same work when the layout mounts.
    })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootErrorBoundary>
      <App />
    </RootErrorBoundary>
  </StrictMode>,
)
