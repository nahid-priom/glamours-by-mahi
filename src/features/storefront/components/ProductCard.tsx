import { memo, useCallback, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Check, Eye, Heart, ShoppingCart } from 'lucide-react'
import { formatBDT } from '@/lib/format'
import { ProductImage } from '@/components/common/ProductImage'
import { ProductRatingLine } from '@/features/product-reviews/components/ProductRatingLine'
import { cn } from '@/lib/utils'
import type { StorefrontProduct, ProductCardVariant } from '../storefront.types'
import { useCart } from '../cart.context'
import { useStorefrontUI } from '../storefront-ui.context'
import { storefrontService } from '../storefront.service'
import { canSpeculativePrefetch } from '../lib/can-prefetch'
import { getDisplayStock } from '../utils/product-display'
import {
  getAutoSelectableVariant,
  requiresVariantSelection,
} from '../utils/product-variants'
import { useProductBadges } from '../hooks/useProductBadges'
import {
  buildBadges,
  getCardCategory,
  getCardPrice,
  getCardProductName,
  getCardRating,
  getCardReviewCount,
  getProductDiscount,
} from './product-card.utils'

interface ProductCardProps {
  product: StorefrontProduct
  variant?: ProductCardVariant
  className?: string
  /** First above-the-fold cards should pass eager/high to protect LCP/INP. */
  imageLoading?: 'lazy' | 'eager'
}

export const ProductCard = memo(function ProductCard({
  product,
  className,
  imageLoading = 'lazy',
}: ProductCardProps) {
  const queryClient = useQueryClient()
  const { addItem, toggleWishlist, isWishlisted } = useCart()
  const { openQuickView, openVariantSelector } = useStorefrontUI()
  const [adding, setAdding] = useState(false)
  const [added, setAdded] = useState(false)
  const feedbackTimer = useRef<number | null>(null)
  const prefetchArmed = useRef(false)

  const wishlisted = isWishlisted(product.id)
  const stock = getDisplayStock(product)
  const outOfStock = stock <= 0
  const discount = getProductDiscount(product)
  const assignedBadges = useProductBadges(product.id)
  const badges = buildBadges(product, discount, assignedBadges)
  const needsOptions = requiresVariantSelection(product)
  const price = getCardPrice(product)

  const prefetchProductDetails = useCallback(() => {
    if (prefetchArmed.current || !product.slug || !canSpeculativePrefetch()) return
    prefetchArmed.current = true
    void queryClient.prefetchQuery({
      queryKey: ['storefront', 'product', product.slug],
      queryFn: () => storefrontService.getProductBySlug(product.slug),
      staleTime: 60_000,
    })
  }, [product.slug, queryClient])

  const handleCta = () => {
    if (outOfStock || adding) return
    if (needsOptions) {
      openVariantSelector({ product, mode: 'add' })
      return
    }
    setAdding(true)
    const matched = getAutoSelectableVariant(product)
    addItem(
      product,
      1,
      matched
        ? {
            variantId: matched.id,
            price: matched.sellingPrice,
            sku: matched.sku,
            maxStock: matched.stock,
          }
        : undefined,
    )
    setAdding(false)
    setAdded(true)
    if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current)
    feedbackTimer.current = window.setTimeout(() => setAdded(false), 900)
  }

  return (
    <article
      data-testid="product-card"
      data-product-id={product.id}
      className={cn(
        'group flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-[#E8E0E4] bg-white',
        'transition-all duration-300 ease-out',
        'hover:-translate-y-1 hover:border-[#FFC6D8]',
        className,
      )}
      onPointerEnter={prefetchProductDetails}
      onFocus={prefetchProductDetails}
    >
      <div className="relative aspect-[4/5] shrink-0 overflow-hidden bg-[var(--sf-primary-soft)]">
        <button
          type="button"
          className="block h-full w-full text-left"
          onClick={() => openQuickView(product)}
          aria-label={`Quick view ${getCardProductName(product)}`}
        >
          <ProductImage
            product={product}
            alt={getCardProductName(product)}
            className="h-full w-full"
            imgClassName="object-cover object-center transition-transform duration-700 ease-out group-hover:scale-110"
            objectFit="cover"
            sizePreset="card"
            srcSet={product.imageSrcSet}
            sizes="(min-width: 1280px) 20vw, (min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
            loading={imageLoading}
          />
        </button>

        {badges.length > 0 && (
          <div className="absolute left-1.5 top-1.5 flex max-w-[calc(100%-2.75rem)] flex-wrap gap-1 sm:left-2 sm:top-2">
            {badges.map((badge) => (
              <span
                key={badge.label}
                className={cn(
                  'flex h-5 items-center rounded-full px-2.5 text-[9px] font-bold uppercase tracking-wide shadow-sm',
                  badge.className,
                )}
                style={badge.style}
              >
                {badge.label}
              </span>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => toggleWishlist(product.id, product.slug)}
          className={cn(
            'absolute right-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-[#FF477E] shadow-md backdrop-blur transition duration-300',
            'hover:scale-110 hover:bg-[#FFF0F5] sm:right-2 sm:top-2',
            wishlisted && 'bg-[#FFF0F5] text-[#A6094D]',
          )}
          aria-label="Wishlist"
        >
          <Heart
            className={cn(
              'h-3.5 w-3.5 transition duration-300 sm:h-4 sm:w-4',
              wishlisted && 'fill-current',
            )}
          />
        </button>

        <div className="absolute bottom-2 right-2 opacity-100 transition duration-300 md:translate-y-2 md:opacity-0 md:group-hover:translate-y-0 md:group-hover:opacity-100">
          <button
            type="button"
            onClick={() => openQuickView(product)}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-[var(--sf-ink)] shadow-md backdrop-blur transition hover:scale-110 hover:text-[var(--sf-rose)]"
            aria-label="Quick view"
          >
            <Eye className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col p-2.5 sm:p-3">
        <Link to={`/product/${product.slug}`} className="block">
          <h3 className="line-clamp-2 text-[13px] font-bold leading-snug text-[#2E2328] transition duration-200 hover:text-[#A6094D] sm:text-sm">
            {getCardProductName(product)}
          </h3>
        </Link>

        <p className="mt-0.5 truncate text-[11px] text-[#71616A]">
          {getCardCategory(product)}
        </p>

        <div className="mt-1.5 min-h-4">
          <ProductRatingLine
            rating={getCardRating(product)}
            count={getCardReviewCount(product)}
          />
        </div>

        <div className="mt-auto flex min-h-6 flex-wrap items-center gap-x-2 gap-y-1 pt-2.5">
          {price > 0 ? (
            <>
              <span className="text-base font-bold text-[#A6094D] sm:text-lg">
                {formatBDT(price)}
              </span>
              {discount > 0 && product.salePrice ? (
                <span className="text-xs text-[#9A8A92] line-through">
                  {formatBDT(product.price)}
                </span>
              ) : null}
              {discount > 0 ? (
                <span className="rounded-full bg-[#FFE4ED] px-2 py-0.5 text-[10px] font-bold text-[#A6094D]">
                  -{discount}%
                </span>
              ) : null}
              {product.unit && discount <= 0 ? (
                <span className="text-[10px] text-[#9A8A92]">/ {product.unit}</span>
              ) : null}
            </>
          ) : (
            <span className="text-xs font-medium text-[#9A8A92]">Price unavailable</span>
          )}
        </div>

        <button
          type="button"
          onClick={handleCta}
          disabled={outOfStock || adding}
          className={cn(
            'mt-3.5 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg text-[11px] font-semibold text-white transition-all duration-300 sm:mt-4 sm:h-10 sm:rounded-xl sm:text-xs',
            outOfStock
              ? 'cursor-not-allowed bg-[#E8E0E4] text-[#9A8A92]'
              : added
                ? 'bg-success'
                : 'bg-[#4A0E1A] shadow-sm hover:-translate-y-0.5 hover:bg-[#A6094D] hover:shadow-[0_10px_22px_-10px_rgba(166,9,77,0.7)] active:translate-y-0 active:scale-[0.98]',
          )}
        >
          {added ? <Check className="h-3.5 w-3.5" /> : <ShoppingCart className="h-3.5 w-3.5" strokeWidth={1.75} />}
          {outOfStock
            ? 'Currently Unavailable'
            : added
              ? 'Added'
              : adding
                ? 'Adding…'
                : needsOptions
                  ? 'Select Options'
                  : 'Add to Cart'}
        </button>
      </div>
    </article>
  )
})
