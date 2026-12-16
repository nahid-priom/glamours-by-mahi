import { Heart, Loader2, Minus, Plus, ShoppingBag } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatBDT } from '@/lib/format'
import { ProductRatingLine } from '@/features/product-reviews/components/ProductRatingLine'
import { cn } from '@/lib/utils'
import type { StorefrontProduct } from '../storefront.types'
import {
  getDiscountPercent,
  getDisplayCategory,
  getDisplayDescription,
  getDisplayName,
  getDisplayPrice,
  getDisplayRating,
  getDisplayReviewCount,
  getDisplayStock,
  getOriginalPrice,
} from '../utils/product-display'
import type { VariantSelection } from '../hooks/useVariantSelection'
import { VariantAttributePicker } from './VariantAttributePicker'
import { ProductTrustCards } from './ProductTrustCards'
import { ProductDetailsAccordion } from './ProductDetailsAccordion'

interface ProductInfoPanelProps {
  product: StorefrontProduct
  qty: number
  onQtyChange: (qty: number) => void
  selection: VariantSelection
  canPurchase: boolean
  selectionHint: string | null
  wishlisted: boolean
  onToggleWishlist: () => void
  onAddToCart: () => void
  onBuyNow: () => void
  isAdding?: boolean
  isBuying?: boolean
}

export function ProductInfoPanel({
  product,
  qty,
  onQtyChange,
  selection,
  canPurchase,
  selectionHint,
  wishlisted,
  onToggleWishlist,
  onAddToCart,
  onBuyNow,
  isAdding = false,
  isBuying = false,
}: ProductInfoPanelProps) {
  const variant = selection.selectedVariant
  const stock = variant ? variant.stock : getDisplayStock(product)
  const outOfStock = stock <= 0
  const displayPrice = variant?.sellingPrice ?? getDisplayPrice(product)
  const originalPrice =
    variant?.compareAtPrice != null && variant.compareAtPrice > displayPrice
      ? variant.compareAtPrice
      : getOriginalPrice(product)
  const onSale = originalPrice > displayPrice && displayPrice > 0
  const discount = onSale
    ? Math.round(((originalPrice - displayPrice) / originalPrice) * 100)
    : getDiscountPercent(product)

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs uppercase tracking-[0.35em] text-slate-500">
          {getDisplayCategory(product)}
        </p>
        <h1 className="mt-3 font-serif text-3xl leading-tight text-[#22171C] lg:text-5xl">
          {getDisplayName(product)}
        </h1>

        <p className="mt-2 text-xs font-medium tracking-wide text-[#6B7280]">
          SKU: {variant?.sku ?? product.sku}
        </p>

        <div className="mt-4">
          <ProductRatingLine
            rating={getDisplayRating(product)}
            count={getDisplayReviewCount(product)}
            className="gap-2 text-sm"
          />
        </div>

        <div className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-3xl font-bold text-[var(--sf-ink)]">{formatBDT(displayPrice)}</span>
          {onSale && discount > 0 ? (
            <>
              <span className="text-base text-[var(--sf-muted)] line-through">
                {formatBDT(originalPrice)}
              </span>
              <span className="rounded-full bg-[var(--sf-primary-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--sf-primary)]">
                {discount}% OFF
              </span>
            </>
          ) : null}
        </div>

        <p className={cn('mt-3 text-sm font-medium', outOfStock ? 'text-[#FF3F7F]' : 'text-green-600')}>
          {outOfStock ? 'Currently Unavailable' : 'In stock'}
        </p>
      </div>

      <p className="text-sm leading-relaxed text-[#6B7280]">{getDisplayDescription(product)}</p>

      {selection.attributes.length > 0 && (
        <div>
          <VariantAttributePicker selection={selection} />
          {selectionHint ? (
            <p className="mt-3 text-xs font-medium text-[#6B7280]">{selectionHint}</p>
          ) : null}
        </div>
      )}

      {!outOfStock && (
        <div className="flex items-center gap-4">
          <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#6B7280]">Quantity</span>
          <div className="flex items-center rounded-full border border-[#22171C]/10 bg-white">
            <button
              type="button"
              onClick={() => onQtyChange(Math.max(1, qty - 1))}
              className="px-4 py-3 text-[#22171C] transition hover:bg-[#FFF9FB]"
              aria-label="Decrease quantity"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="w-10 text-center text-sm font-semibold">{qty}</span>
            <button
              type="button"
              onClick={() => onQtyChange(Math.min(stock, qty + 1))}
              disabled={qty >= stock}
              className="px-4 py-3 text-[#22171C] transition hover:bg-[#FFF9FB] disabled:opacity-40"
              aria-label="Increase quantity"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <div className="hidden lg:block">
        <div className="flex gap-3">
          <Button
            className="h-14 flex-[0.6] rounded-full bg-[var(--sf-primary)] text-sm font-semibold hover:bg-[var(--sf-primary-hover)]"
            disabled={!canPurchase || isAdding}
            onClick={onAddToCart}
          >
            {isAdding ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <ShoppingBag className="h-4 w-4" />
                Add to Cart
              </>
            )}
          </Button>
          <Button
            variant="outline"
            className="h-14 flex-[0.4] rounded-full border-[var(--sf-border)] text-sm font-semibold hover:border-[var(--sf-primary)] hover:bg-[var(--sf-primary-soft)] hover:text-[var(--sf-primary)]"
            disabled={!canPurchase || isBuying}
            onClick={onBuyNow}
          >
            {isBuying ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Buy Now'}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className={cn(
              'h-14 w-14 shrink-0 rounded-full border-[#22171C]/15',
              wishlisted && 'border-[#FF3F7F] text-[#FF3F7F]',
            )}
            onClick={onToggleWishlist}
            aria-label="Toggle wishlist"
          >
            <Heart className={cn('h-5 w-5', wishlisted && 'fill-current')} />
          </Button>
        </div>
      </div>

      <ProductTrustCards />
      <ProductDetailsAccordion product={product} />
    </div>
  )
}
