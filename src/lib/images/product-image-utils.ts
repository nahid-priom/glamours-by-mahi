import {
  deduplicateImageUrls,
  isLocalDemoProductImage,
  isValidImageSource,
  normalizeImageUrl,
  PRODUCT_PLACEHOLDER,
} from './image-utils'

/**
 * Single brand placeholder for missing product media.
 * Do not substitute local demo PNGs — catalog images come from DB storage only.
 */
export const DEFAULT_PRODUCT_IMAGE = PRODUCT_PLACEHOLDER

/** @deprecated Kept for import compatibility; always the brand placeholder. */
export const DEMO_PRODUCT_IMAGES = [PRODUCT_PLACEHOLDER] as const

export interface ProductImage {
  id: string
  url: string
  alt?: string
  isCover: boolean
  sortOrder: number
}

/** Loose product shape supporting legacy image fields */
export interface ProductImageSource {
  id?: string
  productId?: string
  name?: string
  primary_image_url?: string | null
  image_url?: string | null
  primaryImageUrl?: string | null
  image?: string | null
  imageUrl?: string | null
  thumbnail?: string | null
  thumbnailUrl?: string | null
  cover?: string | null
  coverImage?: string | null
  coverImageUrl?: string | null
  hoverImage?: string | null
  gallery?: string[] | null
  images?: Array<string | ProductImage | null | undefined> | null
  alt?: string | null
}

function asUrl(value: unknown): string | null {
  return isValidImageSource(value) ? normalizeImageUrl(value) : null
}

function isPlaceholderUrl(url: string | null | undefined): boolean {
  if (!url) return true
  const value = url.trim()
  return (
    value === PRODUCT_PLACEHOLDER ||
    value === '/images/product-fallback.svg' ||
    isLocalDemoProductImage(value)
  )
}

/** Stable hash retained for non-image deterministic UI needs. */
export function stableHash(value: string): number {
  let hash = 2166136261
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

export function getStableProductImageIndex(productId: string, total: number): number {
  if (total <= 0) return 0
  return stableHash(productId) % total
}

/** Missing product image → brand placeholder (never random local demo assets). */
export function getStableDemoProductImage(_productId?: string | null): string {
  return PRODUCT_PLACEHOLDER
}

/**
 * @deprecated Do not pad galleries with demo assets. Returns empty so callers
 * only show real DB images (or a single placeholder via the cover resolver).
 */
export function getStableAdditionalImages(
  _productId: string | null | undefined,
  _count: number,
  _exclude: string[] = [],
): string[] {
  return []
}

export function normalizeProductImages(product: ProductImageSource): ProductImage[] {
  const images: ProductImage[] = []
  let order = 0

  const push = (url: string | null, isCover = false, alt?: string) => {
    if (!url || isPlaceholderUrl(url)) return
    images.push({
      id: `${product.id ?? 'p'}-img-${order}`,
      url,
      alt: alt ?? product.name ?? product.alt ?? 'Product',
      isCover,
      sortOrder: order++,
    })
  }

  const cover =
    asUrl(product.primary_image_url) ??
    asUrl(product.primaryImageUrl) ??
    asUrl(product.image_url) ??
    asUrl(product.coverImageUrl) ??
    asUrl(product.coverImage) ??
    asUrl(product.cover) ??
    asUrl(product.image) ??
    asUrl(product.imageUrl) ??
    asUrl(product.thumbnail) ??
    asUrl(product.thumbnailUrl)

  if (cover) push(cover, true)

  if (Array.isArray(product.images)) {
    for (const entry of product.images) {
      if (!entry) continue
      if (typeof entry === 'string') {
        push(asUrl(entry), false)
      } else {
        const url = asUrl(entry.url)
        if (!url || isPlaceholderUrl(url)) continue
        images.push({
          id: entry.id || `${product.id ?? 'p'}-img-${order}`,
          url,
          alt: entry.alt ?? product.name ?? 'Product',
          isCover: Boolean(entry.isCover),
          sortOrder: entry.sortOrder ?? order,
        })
        order++
      }
    }
  }

  if (Array.isArray(product.gallery)) {
    for (const g of product.gallery) push(asUrl(g), false)
  }

  const hover = asUrl(product.hoverImage)
  if (hover && !isPlaceholderUrl(hover)) push(hover, false)

  const uniqueUrls = deduplicateImageUrls(images.map((i) => i.url))
  const byUrl = new Map(images.map((i) => [i.url, i]))
  return uniqueUrls.map((url, index) => {
    const existing = byUrl.get(url)!
    return {
      ...existing,
      sortOrder: index,
      isCover: index === 0,
    }
  })
}

/**
 * Cover image priority:
 * 1. authoritative cover fields
 * 2. isCover / sortOrder from images/gallery
 * 3. legacy image fields
 * 4. brand placeholder
 */
export function getProductCoverImage(product: ProductImageSource | null | undefined): string {
  if (!product) return PRODUCT_PLACEHOLDER

  const direct =
    asUrl(product.primary_image_url) ??
    asUrl(product.primaryImageUrl) ??
    asUrl(product.image_url) ??
    asUrl(product.coverImageUrl) ??
    asUrl(product.coverImage) ??
    asUrl(product.cover)
  if (direct && !isPlaceholderUrl(direct)) return direct

  const images = normalizeProductImages(product)
  if (images[0]) return images[0].url

  const legacy =
    asUrl(product.image) ??
    asUrl(product.imageUrl) ??
    asUrl(product.thumbnail) ??
    asUrl(product.thumbnailUrl) ??
    asUrl(product.hoverImage)

  if (legacy && !isPlaceholderUrl(legacy)) return legacy
  return PRODUCT_PLACEHOLDER
}

/** Authoritative shared resolver used by storefront, cart, checkout and POS. */
export function resolveProductImage(product: ProductImageSource | null | undefined): string {
  return getProductCoverImage(product)
}

export function getProductGalleryImages(product: ProductImageSource | null | undefined): string[] {
  if (!product) return [PRODUCT_PLACEHOLDER]
  const images = normalizeProductImages(product)
  const urls = images.map((i) => i.url)
  return urls.length > 0 ? urls : [PRODUCT_PLACEHOLDER]
}
