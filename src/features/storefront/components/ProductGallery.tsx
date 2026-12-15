import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { ProductImage } from '@/components/common/ProductImage'
import {
  isLocalDemoProductImage,
  PRODUCT_PLACEHOLDER,
} from '@/lib/images/image-utils'
import type { StorefrontProduct } from '../storefront.types'
import { getDisplayAlt, getDisplayGallery, getDisplayImage } from '../utils/product-display'

function isRealCatalogImage(url: string | null | undefined): url is string {
  if (!url?.trim()) return false
  const value = url.trim()
  if (value === PRODUCT_PLACEHOLDER) return false
  if (value === '/images/product-fallback.svg') return false
  if (isLocalDemoProductImage(value)) return false
  return true
}

interface ProductGalleryProps {
  product: StorefrontProduct
  /** When a variant is selected, prefer its image as the active cover */
  activeVariantImage?: string | null
  className?: string
}

function ThumbnailStrip({
  images,
  alt,
  productId,
  activeIndex,
  onSelect,
}: {
  images: string[]
  alt: string
  productId: string
  activeIndex: number
  onSelect: (index: number) => void
}) {
  if (images.length <= 1) return null

  return (
    <div
      className="mt-3 grid grid-cols-3 gap-2 sm:mt-4 sm:gap-3"
      role="listbox"
      aria-label="Product images"
    >
      {images.map((src, index) => {
        const selected = activeIndex === index
        return (
          <button
            key={`${src}-thumb-${index}`}
            type="button"
            role="option"
            aria-selected={selected}
            onClick={() => onSelect(index)}
            className={cn(
              'relative aspect-square overflow-hidden rounded-xl border-2 bg-[#FFF9FB] transition sm:rounded-2xl',
              selected
                ? 'border-[#4A0E1A] shadow-sm'
                : 'border-transparent opacity-80 hover:opacity-100 hover:border-[#4A0E1A]/30',
            )}
          >
            <ProductImage
              product={{ id: `${productId}-thumb-${index}`, name: alt, imageUrl: src }}
              alt={`View image ${index + 1}`}
              aspectRatio="square"
              className="w-full"
              objectFit="cover"
              loading="lazy"
            />
          </button>
        )
      })}
    </div>
  )
}

function MobileGallery({
  images,
  alt,
  productId,
  activeIndex,
  onIndexChange,
}: {
  images: string[]
  alt: string
  productId: string
  activeIndex: number
  onIndexChange: (index: number) => void
}) {
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    el.scrollTo({ left: el.clientWidth * activeIndex, behavior: 'smooth' })
  }, [activeIndex])

  const handleScroll = () => {
    const el = scrollRef.current
    if (!el) return
    const index = Math.round(el.scrollLeft / Math.max(el.clientWidth, 1))
    onIndexChange(index)
  }

  return (
    <>
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex snap-x snap-mandatory overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {images.map((src, index) => (
          <div
            key={`${src}-${index}`}
            className="w-full shrink-0 snap-center overflow-hidden rounded-3xl bg-white"
          >
            <ProductImage
              product={{ id: `${alt}-${index}`, name: alt, imageUrl: src }}
              alt={alt}
              aspectRatio="square"
              className="w-full"
              loading={index === 0 ? 'eager' : 'lazy'}
              objectFit="cover"
            />
          </div>
        ))}
      </div>
      <ThumbnailStrip
        images={images}
        alt={alt}
        productId={productId}
        activeIndex={activeIndex}
        onSelect={onIndexChange}
      />
    </>
  )
}

export function ProductGallery({ product, activeVariantImage, className }: ProductGalleryProps) {
  const cover = getDisplayImage(product)
  const gallery = getDisplayGallery(product)
  const premiumGallery =
    product.galleryPremium && product.galleryPremium.length > 0
      ? product.galleryPremium
      : gallery
  const premiumCover = product.imagePremium?.trim() || cover
  const variantCover = activeVariantImage?.trim() || null
  // Real DB/storage images only — never local /products/*.png demos or padded placeholders.
  // Thumbs use card-sized URLs; main stage prefers premium transforms.
  const thumbImages = [
    ...(variantCover ? [variantCover] : []),
    cover,
    ...gallery.filter((url) => url !== cover && url !== variantCover),
  ]
    .filter(isRealCatalogImage)
    .filter((url, index, arr) => arr.indexOf(url) === index)
    .slice(0, 8)
  const mainImages = [
    ...(variantCover ? [variantCover] : []),
    premiumCover,
    ...premiumGallery.filter((url) => url !== premiumCover && url !== variantCover),
  ]
    .filter(isRealCatalogImage)
    .filter((url, index, arr) => arr.indexOf(url) === index)
    .slice(0, 8)
  const images = mainImages.length > 0 ? mainImages : [PRODUCT_PLACEHOLDER]
  const thumbs = thumbImages.length > 0 ? thumbImages : images
  const alt = getDisplayAlt(product)
  const [activeIndex, setActiveIndex] = useState(0)
  const [zoomed, setZoomed] = useState(false)

  useEffect(() => {
    setActiveIndex(0)
  }, [variantCover, product.id])

  const activeImage = images[activeIndex] ?? images[0] ?? PRODUCT_PLACEHOLDER

  return (
    <div className={cn('min-w-0', className)}>
      <div className="lg:hidden">
        <MobileGallery
          images={images}
          alt={alt}
          productId={product.id}
          activeIndex={activeIndex}
          onIndexChange={setActiveIndex}
        />
      </div>

      <div className="hidden lg:block lg:max-w-[600px]">
        <div
          className="group relative overflow-hidden rounded-[32px] bg-white shadow-[0_8px_40px_-16px_rgba(17,17,17,0.12)]"
          onMouseEnter={() => setZoomed(true)}
          onMouseLeave={() => setZoomed(false)}
        >
          <ProductImage
            product={{ id: product.id, name: alt, imageUrl: activeImage }}
            alt={alt}
            aspectRatio="square"
            className="w-full"
            loading="eager"
            objectFit="cover"
            sizePreset="premium"
            srcSet={activeIndex === 0 ? product.imageSrcSet : undefined}
            imgClassName={cn('transition-transform duration-500', zoomed && 'scale-110')}
          />
        </div>
        <ThumbnailStrip
          images={thumbs}
          alt={alt}
          productId={product.id}
          activeIndex={activeIndex}
          onSelect={setActiveIndex}
        />
      </div>
    </div>
  )
}
