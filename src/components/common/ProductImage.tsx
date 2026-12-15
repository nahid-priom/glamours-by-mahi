import { AppImage } from './AppImage'
import { PRODUCT_PLACEHOLDER } from '@/lib/images/image-utils'
import { PRODUCT_IMAGE_SIZES } from '@/lib/images/product-image-presets'
import {
  resolveProductImage,
  type ProductImageSource,
} from '@/lib/images/product-image-utils'

type ProductImageProps = {
  product: ProductImageSource
  alt?: string
  className?: string
  imgClassName?: string
  loading?: 'lazy' | 'eager'
  fetchPriority?: 'high' | 'low' | 'auto'
  aspectRatio?: 'square' | 'portrait' | 'video' | 'auto'
  objectFit?: 'cover' | 'contain' | 'fill'
  sizes?: string
  /** Responsive candidates (Supabase transform srcset). */
  srcSet?: string | null
  /** Hint for default sizes when caller omits `sizes`. */
  sizePreset?: 'thumb' | 'card' | 'premium'
}

/**
 * Shared product image renderer. The resolver is deterministic, and AppImage
 * provides the loading skeleton plus a single guarded fallback on failure.
 */
export function ProductImage({
  product,
  alt,
  className,
  imgClassName,
  loading = 'lazy',
  fetchPriority,
  aspectRatio = 'auto',
  objectFit = 'cover',
  sizes,
  srcSet,
  sizePreset = 'card',
}: ProductImageProps) {
  return (
    <AppImage
      src={resolveProductImage(product)}
      srcSet={srcSet}
      fallbackSrc={PRODUCT_PLACEHOLDER}
      alt={alt?.trim() || product.name?.trim() || 'Product'}
      className={className}
      imgClassName={imgClassName}
      loading={loading}
      fetchPriority={fetchPriority}
      aspectRatio={aspectRatio}
      objectFit={objectFit}
      sizes={sizes ?? PRODUCT_IMAGE_SIZES[sizePreset]}
    />
  )
}
