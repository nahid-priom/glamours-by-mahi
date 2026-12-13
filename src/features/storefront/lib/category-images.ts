import { PRODUCT_PLACEHOLDER } from '@/lib/images/image-utils'

/**
 * Category cover when DB `image_url` is missing.
 * Uses the brand placeholder — not local demo product PNGs.
 */
export function getCategoryFallback(_slug: string): string {
  return PRODUCT_PLACEHOLDER
}
