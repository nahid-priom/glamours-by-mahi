import { Outlet } from 'react-router-dom'
import { CartProvider } from './cart.context'
import { StorefrontUIProvider } from './storefront-ui.context'
import { AccountProvider } from './account/account.context'
import { StoreHeader } from './components/StoreHeader'
import { Footer } from './components/Footer'
import { FloatingCornerActions } from './components/FloatingCornerActions'
import { StorefrontPrefetch } from './components/StorefrontPrefetch'
import { StorefrontDocumentMeta } from './components/StorefrontDocumentMeta'
import { MobileBottomNav } from './components/MobileBottomNav'
import { SearchModal } from './components/SearchModal'
import { QuickViewModal, CartDrawer } from './components/QuickViewModal'
import { VariantSelectionModal } from './components/VariantSelectionModal'
import { PWAStorefrontShell } from '@/features/pwa/shell/PWAStorefrontShell'
import { usePWAOptional } from '@/features/pwa/core'
import type { CSSProperties } from 'react'

function StorefrontShell() {
  const pwa = usePWAOptional()
  const installBarHeight = pwa?.installBarHeight ?? 0

  const layoutStyle = {
    '--pwa-install-bar-height': `${installBarHeight}px`,
  } as CSSProperties

  return (
    <PWAStorefrontShell>
      <div
        className="flex min-h-screen flex-col overflow-x-hidden bg-[var(--sf-bg)] font-sans text-[var(--sf-ink)]"
        style={layoutStyle}
      >
        <StoreHeader />
        {/* Mobile: 64px header. sm+: utility 36 + main 88. lg+: + icon nav ≈ 176. */}
        <main
          className={
            'flex-1 overflow-x-hidden pb-24 lg:pb-0 ' +
            'pt-[calc(64px+var(--pwa-install-bar-height,0px)+env(safe-area-inset-top,0px))] ' +
            'sm:pt-[calc(124px+var(--pwa-install-bar-height,0px)+env(safe-area-inset-top,0px))] ' +
            'lg:pt-[calc(180px+var(--pwa-install-bar-height,0px)+env(safe-area-inset-top,0px))]'
          }
        >
          <Outlet />
        </main>
        <Footer />
        <FloatingCornerActions />
        <StorefrontPrefetch />
        <StorefrontDocumentMeta />
        <MobileBottomNav />
        <SearchModal />
        <QuickViewModal />
        <VariantSelectionModal />
        <CartDrawer />
      </div>
    </PWAStorefrontShell>
  )
}

export function StorefrontLayout() {
  return (
    <CartProvider>
      <StorefrontUIProvider>
        <AccountProvider>
          <StorefrontShell />
        </AccountProvider>
      </StorefrontUIProvider>
    </CartProvider>
  )
}
