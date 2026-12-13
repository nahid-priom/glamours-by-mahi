/** Shared product placeholder — fashion-neutral brand asset */
export const PRODUCT_PLACEHOLDER = '/images/product-placeholder.svg'

/** Professional common fallback used across POS product cards and previews. */
export const POS_PRODUCT_FALLBACK = '/images/product-fallback.svg'

/**
 * Legacy local demo assets under /products/*.png (removed from public/).
 * Never treat these as real catalog media.
 */
export function isLocalDemoProductImage(src: unknown): boolean {
  if (typeof src !== 'string') return false
  const value = src.trim().toLowerCase()
  if (!value) return true
  if (value === PRODUCT_PLACEHOLDER || value === POS_PRODUCT_FALLBACK) return false
  if (value === '/images/product-fallback.svg') return false
  // Exact legacy demo folder (not admin route /products/...)
  if (/^\/?products\/[^/]+\.(png|jpe?g|webp|gif|svg)(\?.*)?$/i.test(value)) return true
  if (/^\/?public\/products\//i.test(value)) return true
  return false
}

export function isValidImageSource(src: unknown): src is string {
  if (typeof src !== 'string') return false
  const value = src.trim()
  if (!value || value === 'undefined' || value === 'null') return false
  if (isLocalDemoProductImage(value)) return false
  if (value.startsWith('data:') || value.startsWith('blob:')) return true
  if (value.startsWith('/')) return true
  if (value.startsWith('./') || value.startsWith('../')) return true
  try {
    const url = new URL(value, typeof window !== 'undefined' ? window.location.origin : 'https://local')
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

export function normalizeImageUrl(src: unknown, fallback = PRODUCT_PLACEHOLDER): string {
  if (!isValidImageSource(src)) return fallback
  const value = src.trim()
  if (isLocalDemoProductImage(value)) return fallback
  if (value.startsWith('http://') || value.startsWith('https://') || value.startsWith('data:') || value.startsWith('blob:')) {
    return value
  }
  // Root the path so it survives navigation from nested routes, and strip a
  // mistakenly stored `public/` prefix (Vite serves public assets from `/`).
  let path = value.replace(/^\.?\//, '').replace(/^\.\.\//, '')
  if (path.startsWith('public/')) path = path.slice('public/'.length)
  return `/${path}`
}

export function getFallbackImage(): string {
  return PRODUCT_PLACEHOLDER
}

export function deduplicateImageUrls(urls: Array<string | null | undefined>): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const raw of urls) {
    if (!isValidImageSource(raw)) continue
    const url = normalizeImageUrl(raw)
    if (seen.has(url)) continue
    seen.add(url)
    result.push(url)
  }
  return result
}
