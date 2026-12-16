/** Shared public raster media policy for storefront / website / product uploads. */

export const PUBLIC_IMAGE_MAX_BYTES = 49_999
export const PUBLIC_IMAGE_SOURCE_MAX_BYTES = 25 * 1024 * 1024
export const PUBLIC_IMAGE_ACCEPT =
  'image/jpeg,image/png,image/webp,image/avif,image/gif'

export const PUBLIC_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
])

export type PublicImageProfile =
  | 'productThumb'
  | 'productCard'
  | 'productDetail'
  | 'desktopHero'
  | 'mobileHero'
  | 'promoBanner'
  | 'category'
  | 'collection'
  | 'logo'
  | 'decorative'

export const PUBLIC_IMAGE_PROFILES: Record<
  PublicImageProfile,
  { maxWidth: number; maxHeight: number; preferQuality: number }
> = {
  productThumb: { maxWidth: 320, maxHeight: 400, preferQuality: 0.55 },
  productCard: { maxWidth: 480, maxHeight: 600, preferQuality: 0.52 },
  productDetail: { maxWidth: 800, maxHeight: 1000, preferQuality: 0.5 },
  desktopHero: { maxWidth: 1440, maxHeight: 720, preferQuality: 0.48 },
  mobileHero: { maxWidth: 768, maxHeight: 480, preferQuality: 0.48 },
  promoBanner: { maxWidth: 960, maxHeight: 480, preferQuality: 0.48 },
  category: { maxWidth: 400, maxHeight: 400, preferQuality: 0.5 },
  collection: { maxWidth: 640, maxHeight: 640, preferQuality: 0.5 },
  logo: { maxWidth: 256, maxHeight: 256, preferQuality: 0.6 },
  decorative: { maxWidth: 400, maxHeight: 200, preferQuality: 0.45 },
}

export function validatePublicImageSource(file: File): string | null {
  if (!PUBLIC_IMAGE_TYPES.has(file.type) && !file.type.startsWith('image/')) {
    return 'Use a JPEG, PNG, WebP, or AVIF image.'
  }
  if (file.size > PUBLIC_IMAGE_SOURCE_MAX_BYTES) {
    return 'Source image must be 25 MB or smaller.'
  }
  return null
}

export function validateOptimizedPublicImage(file: Blob): string | null {
  if (file.size > PUBLIC_IMAGE_MAX_BYTES) {
    return `Optimized image must be under ${PUBLIC_IMAGE_MAX_BYTES} bytes (got ${file.size}).`
  }
  const type = file.type || ''
  if (type && type !== 'image/avif' && type !== 'image/webp') {
    return 'Optimized image must be AVIF or WebP.'
  }
  return null
}
