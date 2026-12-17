import {
  DELIVERY_CHARGE,
  FREE_DELIVERY_THRESHOLD,
} from '@/lib/constants'
import { getStorageItem, setStorageItem, STORAGE_KEYS } from '@/lib/storage'
import { resolveProductImage } from '@/lib/images/product-image-utils'
import type { CartItem, CartState, WishlistItem } from './storefront.types'
import type { StorefrontProduct } from './storefront.types'
import {
  formatVariantLabel,
  getAutoSelectableVariant,
} from './utils/product-variants'

const EMPTY_CART: CartState = { items: [], updatedAt: new Date().toISOString() }

function loadCart(): CartState {
  return getStorageItem<CartState>(STORAGE_KEYS.cart, EMPTY_CART)
}

function saveCart(cart: CartState): CartState {
  const next = { ...cart, updatedAt: new Date().toISOString() }
  setStorageItem(STORAGE_KEYS.cart, next)
  return next
}

function loadWishlist(): WishlistItem[] {
  return getStorageItem<WishlistItem[]>(STORAGE_KEYS.wishlist, [])
}

function saveWishlist(items: WishlistItem[]): WishlistItem[] {
  setStorageItem(STORAGE_KEYS.wishlist, items)
  return items
}

function cartKey(item: Pick<CartItem, 'productId' | 'variantId'>): string {
  return item.variantId ? `${item.productId}:${item.variantId}` : item.productId
}

export type AddToCartOptions = {
  variantId?: string
  size?: string
  color?: string
  price?: number
  sku?: string
  name?: string
  maxStock?: number
}

function toCartItem(
  product: StorefrontProduct,
  quantity: number,
  options?: AddToCartOptions,
): CartItem {
  // Only a variant explicitly chosen by the caller, or one that requires no
  // customer choice, may be used. Never guess between multiple combinations.
  const variant =
    (options?.variantId
      ? product.catalogVariants?.find((v) => v.id === options.variantId)
      : undefined) ?? getAutoSelectableVariant(product)

  const selectedOptions = variant?.optionValues?.filter((ov) => ov.option && ov.value)
  const variantLabel = formatVariantLabel(selectedOptions)
  const safeName = options?.name?.trim() || product.name?.trim() || 'Product'

  return {
    productId: product.id,
    variantId: variant?.id,
    slug: product.slug,
    name: safeName,
    sku: options?.sku ?? variant?.sku ?? product.sku,
    price: options?.price ?? variant?.sellingPrice ?? product.displayPrice,
    quantity,
    image: variant?.image || resolveProductImage(product),
    pendingImagePath: variant?.image ? undefined : product.pendingImagePath,
    alt: product.alt || safeName,
    maxStock: options?.maxStock ?? variant?.stock ?? product.stock,
    size: options?.size,
    color: options?.color,
    selectedOptions,
    variantLabel: variantLabel || undefined,
  }
}

export function calcSubtotal(items: CartItem[]): number {
  return items.reduce((sum, i) => sum + i.price * i.quantity, 0)
}

export function calcDeliveryCharge(subtotal: number): number {
  return subtotal >= FREE_DELIVERY_THRESHOLD || subtotal === 0 ? 0 : DELIVERY_CHARGE
}

export function calcCartTotal(items: CartItem[]): {
  subtotal: number
  deliveryCharge: number
  total: number
  itemCount: number
} {
  const subtotal = calcSubtotal(items)
  const deliveryCharge = calcDeliveryCharge(subtotal)
  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0)
  return { subtotal, deliveryCharge, total: subtotal + deliveryCharge, itemCount }
}

export const cartService = {
  getCart(): CartState {
    return loadCart()
  },

  setCart(items: CartItem[]): CartState {
    return saveCart({ items, updatedAt: new Date().toISOString() })
  },

  addItem(product: StorefrontProduct, quantity = 1, options?: AddToCartOptions): CartState {
    const cart = loadCart()
    const draft = toCartItem(product, quantity, options)
    const key = cartKey(draft)
    const existing = cart.items.find((i) => cartKey(i) === key)
    const maxStock = draft.maxStock
    const qty = Math.min((existing?.quantity ?? 0) + quantity, maxStock)

    const items = existing
      ? cart.items.map((i) =>
          cartKey(i) === key
            ? { ...i, ...draft, quantity: qty }
            : i,
        )
      : [...cart.items, { ...draft, quantity: Math.min(quantity, maxStock) }]

    return saveCart({ ...cart, items })
  },

  /** Replace the placeholder of rows that were added before their image was ready. */
  setResolvedImage(path: string, url: string): CartState {
    const cart = loadCart()
    const items = cart.items.map((i) => {
      if (i.pendingImagePath !== path) return i
      const { pendingImagePath: _done, ...rest } = i
      return { ...rest, image: url }
    })
    return saveCart({ ...cart, items })
  },

  updateQuantity(productId: string, quantity: number, variantId?: string): CartState {
    const cart = loadCart()
    const key = cartKey({ productId, variantId })
    if (quantity <= 0) {
      return saveCart({
        ...cart,
        items: cart.items.filter((i) => cartKey(i) !== key),
      })
    }
    const items = cart.items.map((i) =>
      cartKey(i) === key ? { ...i, quantity: Math.min(quantity, i.maxStock) } : i,
    )
    return saveCart({ ...cart, items })
  },

  /**
   * Replace an existing cart row with a different variant of the same
   * product. Quantity is preserved up to the new variant's stock; rows for
   * the same target variant are merged instead of duplicated.
   */
  changeItemVariant(
    previous: Pick<CartItem, 'productId' | 'variantId'>,
    product: StorefrontProduct,
    options: AddToCartOptions & { variantId: string },
  ): CartState {
    const cart = loadCart()
    const previousKey = cartKey(previous)
    const current = cart.items.find((i) => cartKey(i) === previousKey)
    const quantity = Math.max(1, current?.quantity ?? 1)

    const draft = toCartItem(product, quantity, options)
    const targetKey = cartKey(draft)
    const withoutPrevious = cart.items.filter((i) => cartKey(i) !== previousKey)
    const existingTarget = withoutPrevious.find((i) => cartKey(i) === targetKey)

    const mergedQty = Math.min(
      (existingTarget?.quantity ?? 0) + quantity,
      draft.maxStock,
    )
    const items = existingTarget
      ? withoutPrevious.map((i) =>
          cartKey(i) === targetKey ? { ...i, ...draft, quantity: mergedQty } : i,
        )
      : [...withoutPrevious, { ...draft, quantity: Math.min(quantity, draft.maxStock) }]

    return saveCart({ ...cart, items })
  },

  removeItem(productId: string, variantId?: string): CartState {
    const cart = loadCart()
    const key = cartKey({ productId, variantId })
    return saveCart({
      ...cart,
      items: cart.items.filter((i) => cartKey(i) !== key),
    })
  },

  clearCart(): CartState {
    return saveCart(EMPTY_CART)
  },

  getWishlist(): WishlistItem[] {
    return loadWishlist()
  },

  /** Replace local wishlist mirror (used after account sync). */
  replaceWishlist(items: WishlistItem[]): WishlistItem[] {
    return saveWishlist(items)
  },

  toggleWishlist(productId: string, slug: string): WishlistItem[] {
    const list = loadWishlist()
    const exists = list.find((w) => w.productId === productId)
    if (exists) {
      return saveWishlist(list.filter((w) => w.productId !== productId))
    }
    return saveWishlist([{ productId, slug, addedAt: new Date().toISOString() }, ...list])
  },

  isWishlisted(productId: string): boolean {
    return loadWishlist().some((w) => w.productId === productId)
  },
}

/** Same-tab CartProvider refresh (storage events only fire cross-tab). */
export const WISHLIST_UPDATED_EVENT = 'ggbm:wishlist-updated'

export function notifyWishlistUpdated(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(WISHLIST_UPDATED_EVENT))
}
