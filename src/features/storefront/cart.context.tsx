import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  cartService,
  calcCartTotal,
  notifyWishlistUpdated,
  WISHLIST_UPDATED_EVENT,
  type AddToCartOptions,
} from './cart.service'
import type { CartItem, StorefrontProduct, WishlistItem } from './storefront.types'
import { storefrontSupabase } from '@/lib/supabase/client'
import { resolveStorefrontImageUrl } from './repositories/storefront-catalog.repository'

interface CartContextValue {
  items: CartItem[]
  itemCount: number
  subtotal: number
  deliveryCharge: number
  total: number
  wishlistIds: Set<string>
  addItem: (product: StorefrontProduct, qty?: number, options?: AddToCartOptions) => void
  changeItemVariant: (
    previous: { productId: string; variantId?: string },
    product: StorefrontProduct,
    options: AddToCartOptions & { variantId: string },
  ) => void
  updateQuantity: (productId: string, qty: number, variantId?: string) => void
  removeItem: (productId: string, variantId?: string) => void
  clearCart: () => void
  toggleWishlist: (productId: string, slug: string) => void
  isWishlisted: (productId: string) => boolean
  refresh: () => void
  syncAccountWishlist: () => Promise<void>
}

const CartContext = createContext<CartContextValue | null>(null)

function applyAccountWishlistIds(ids: string[]): void {
  const existing = cartService.getWishlist()
  const byId = new Map(existing.map((w) => [w.productId, w]))
  const next: WishlistItem[] = ids.map((productId) => {
    const prev = byId.get(productId)
    return (
      prev ?? {
        productId,
        slug: productId,
        addedAt: new Date().toISOString(),
      }
    )
  })
  cartService.replaceWishlist(next)
  notifyWishlistUpdated()
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(() => cartService.getCart().items)
  const [wishlistIds, setWishlistIds] = useState<Set<string>>(
    () => new Set(cartService.getWishlist().map((w) => w.productId)),
  )

  const refresh = useCallback(() => {
    setItems(cartService.getCart().items)
    setWishlistIds(new Set(cartService.getWishlist().map((w) => w.productId)))
  }, [])

  const syncAccountWishlist = useCallback(async () => {
    const { data: auth } = await storefrontSupabase.auth.getSession()
    if (!auth.session) return

    const mod = await import('./account/account.service')
    const account = await mod.fetchMyAccount().catch(() => null)
    if (!account) return

    // Push guest/local items that are still shop-visible
    const { storefrontService } = await import('./storefront.service')
    const local = cartService.getWishlist()
    if (local.length > 0) {
      const localIds = local.map((w) => w.productId)
      const visibleLocal = await storefrontService.getProductsByIds(localIds, localIds.length)
      const visibleSet = new Set(visibleLocal.map((p) => p.id))
      for (const item of local) {
        if (!visibleSet.has(item.productId)) continue
        try {
          await mod.addWishlistProduct(item.productId)
        } catch {
          /* ignore duplicates */
        }
      }
    }

    const ids = await mod.fetchWishlistProductIds()
    const available = ids.length
      ? await storefrontService.getProductsByIds(ids, ids.length)
      : []
    const availableIds = available.map((p) => p.id)
    const availableSet = new Set(availableIds)

    // Drop draft / unpublished / deleted products from the account wishlist
    for (const id of ids) {
      if (availableSet.has(id)) continue
      try {
        await mod.removeWishlistProduct(id)
      } catch {
        /* best-effort prune */
      }
    }

    applyAccountWishlistIds(availableIds)
    refresh()
  }, [refresh])

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key?.startsWith('oms_')) refresh()
    }
    const onWishlist = () => refresh()
    window.addEventListener('storage', onStorage)
    window.addEventListener(WISHLIST_UPDATED_EVENT, onWishlist)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener(WISHLIST_UPDATED_EVENT, onWishlist)
    }
  }, [refresh])

  useEffect(() => {
    let cancelled = false

    const boot = async () => {
      const { data } = await storefrontSupabase.auth.getSession()
      if (cancelled || !data.session) return
      await syncAccountWishlist()
    }
    void boot()

    const { data: sub } = storefrontSupabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        void syncAccountWishlist()
      }
      if (event === 'SIGNED_OUT') {
        // Keep guest local wishlist; just refresh UI from storage
        refresh()
      }
    })

    return () => {
      cancelled = true
      sub.subscription.unsubscribe()
    }
  }, [refresh, syncAccountWishlist])

  // Items added (or reloaded) before their image was signed get the real image here.
  useEffect(() => {
    for (const path of new Set(items.flatMap((i) => i.pendingImagePath ?? []))) {
      void resolveStorefrontImageUrl(path, 'card')
        .then((url) => {
          if (!url) return
          cartService.setResolvedImage(path, url)
          refresh()
        })
        .catch(() => {
          /* keeps the placeholder; retried on the next cart change */
        })
    }
  }, [items, refresh])

  const totals = useMemo(() => calcCartTotal(items), [items])

  const addItem = useCallback(
    (product: StorefrontProduct, qty = 1, options?: AddToCartOptions) => {
      cartService.addItem(product, qty, options)
      refresh()
    },
    [refresh],
  )

  const changeItemVariant = useCallback(
    (
      previous: { productId: string; variantId?: string },
      product: StorefrontProduct,
      options: AddToCartOptions & { variantId: string },
    ) => {
      cartService.changeItemVariant(previous, product, options)
      refresh()
    },
    [refresh],
  )

  const updateQuantity = useCallback((productId: string, qty: number, variantId?: string) => {
    cartService.updateQuantity(productId, qty, variantId)
    refresh()
  }, [refresh])

  const removeItem = useCallback((productId: string, variantId?: string) => {
    cartService.removeItem(productId, variantId)
    refresh()
  }, [refresh])

  const clearCart = useCallback(() => {
    cartService.clearCart()
    refresh()
  }, [refresh])

  const toggleWishlist = useCallback(
    (productId: string, slug: string) => {
      const wasWishlisted = cartService.getWishlist().some((w) => w.productId === productId)
      cartService.toggleWishlist(productId, slug)
      refresh()

      void (async () => {
        const { data: auth } = await storefrontSupabase.auth.getSession()
        if (!auth.session) return
        try {
          const mod = await import('./account/account.service')
          const account = await mod.fetchMyAccount()
          if (!account) return
          if (wasWishlisted) await mod.removeWishlistProduct(productId)
          else await mod.addWishlistProduct(productId)
          // Keep My Account wishlist query fresh
          window.dispatchEvent(new CustomEvent('ggbm:wishlist-account-changed'))
        } catch {
          /* local mirror stays; next syncAccountWishlist can reconcile */
        }
      })()
    },
    [refresh],
  )

  const isWishlisted = useCallback(
    (productId: string) => wishlistIds.has(productId),
    [wishlistIds],
  )

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      itemCount: totals.itemCount,
      subtotal: totals.subtotal,
      deliveryCharge: totals.deliveryCharge,
      total: totals.total,
      wishlistIds,
      addItem,
      changeItemVariant,
      updateQuantity,
      removeItem,
      clearCart,
      toggleWishlist,
      isWishlisted,
      refresh,
      syncAccountWishlist,
    }),
    [
      items,
      totals,
      wishlistIds,
      addItem,
      changeItemVariant,
      updateQuantity,
      removeItem,
      clearCart,
      toggleWishlist,
      isWishlisted,
      refresh,
      syncAccountWishlist,
    ],
  )

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used within CartProvider')
  return ctx
}
