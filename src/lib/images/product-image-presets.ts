/**
 * On-the-fly Supabase Storage image transform presets.
 * Used by ERP + storefront so cards load small bytes and PDP gets premium width.
 */

export type ProductImagePreset = 'thumb' | 'card' | 'premium' | 'original'

export type ProductImageTransform = {
  width: number
  height?: number
  resize: 'cover' | 'contain' | 'fill'
  quality: number
}

/** Pixel widths for each display surface. */
export const PRODUCT_IMAGE_PRESET_WIDTH: Record<Exclude<ProductImagePreset, 'original'>, number> =
  {
    thumb: 128,
    card: 480,
    premium: 1400,
  }

export const PRODUCT_IMAGE_TRANSFORM: Record<
  Exclude<ProductImagePreset, 'original'>,
  ProductImageTransform
> = {
  thumb: { width: 128, resize: 'cover', quality: 70 },
  card: { width: 480, resize: 'cover', quality: 75 },
  premium: { width: 1400, resize: 'contain', quality: 82 },
}

/** Default `sizes` hints when rendering with srcset. */
export const PRODUCT_IMAGE_SIZES: Record<Exclude<ProductImagePreset, 'original'>, string> = {
  thumb: '128px',
  card: '(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 280px',
  premium: '(max-width: 768px) 100vw, 640px',
}

export function transformOptionsForPreset(
  preset: ProductImagePreset,
): ProductImageTransform | undefined {
  if (preset === 'original') return undefined
  return PRODUCT_IMAGE_TRANSFORM[preset]
}
