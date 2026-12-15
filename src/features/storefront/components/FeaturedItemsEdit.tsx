import { useRef, useState, type MouseEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, ShoppingCart } from 'lucide-react'
import { formatBDT } from '@/lib/format'
import { ProductImage } from '@/components/common/ProductImage'
import { cn } from '@/lib/utils'
import type { StorefrontProduct } from '../storefront.types'
import { useCart } from '../cart.context'
import { useStorefrontUI } from '../storefront-ui.context'
import { getDisplayStock } from '../utils/product-display'
import {
  getAutoSelectableVariant,
  requiresVariantSelection,
} from '../utils/product-variants'
import { useProductBadges } from '../hooks/useProductBadges'
import {
  getCardCategory,
  getCardPrice,
  getCardProductName,
  getProductDiscount,
} from './product-card.utils'

interface FeaturedItemsEditProps {
  products: StorefrontProduct[]
  title?: string
  description?: string
}

type TileVariant = 'hero' | 'wide' | 'compact'

function useFeaturedCart(product: StorefrontProduct) {
  const { addItem } = useCart()
  const { openVariantSelector } = useStorefrontUI()
  const [adding, setAdding] = useState(false)
  const [added, setAdded] = useState(false)
  const timer = useRef<number | null>(null)

  const outOfStock = getDisplayStock(product) <= 0
  const needsOptions = requiresVariantSelection(product)

  const handleCart = (e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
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
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setAdded(false), 900)
  }

  return { handleCart, outOfStock, adding, added }
}

function FeaturedBadges({
  product,
  discount,
}: {
  product: StorefrontProduct
  discount: number
}) {
  const badges = useProductBadges(product.id)
  if (badges.length === 0 && discount <= 0) return null

  return (
    <div className="absolute left-2.5 top-2.5 z-10 flex flex-wrap gap-1.5">
      {badges.map((badge) => (
        <span
          key={badge.id}
          className="rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide shadow-sm"
          style={{ backgroundColor: badge.bgColor, color: badge.textColor }}
        >
          {badge.label}
        </span>
      ))}
      {discount > 0 ? (
        <span className="rounded-full bg-[#1A1A1A] px-2 py-0.5 text-[9px] font-bold text-white shadow-sm">
          -{discount}%
        </span>
      ) : null}
    </div>
  )
}

function FeaturedTile({
  product,
  index,
  variant,
  className,
}: {
  product: StorefrontProduct
  index: number
  variant: TileVariant
  className?: string
}) {
  const { handleCart, outOfStock, adding, added } = useFeaturedCart(product)
  const price = getCardPrice(product)
  const name = getCardProductName(product)
  const category = getCardCategory(product)
  const discount = getProductDiscount(product)
  const label = `${String(index + 1).padStart(2, '0')} — ${category}`

  const cartLabel = outOfStock ? 'Currently Unavailable' : added ? 'Added' : 'Add to cart'

  if (variant === 'wide') {
    return (
      <article
        className={cn(
          'group flex min-h-0 overflow-hidden rounded-xl bg-white shadow-sm',
          className,
        )}
      >
        <Link
          to={`/product/${product.slug}`}
          className="relative w-[42%] shrink-0 overflow-hidden bg-[#E8D5C4] sm:w-[46%]"
        >
          <ProductImage
            product={product}
            alt={name}
            className="h-full w-full"
            imgClassName="object-cover object-center transition duration-700 group-hover:scale-[1.03]"
            objectFit="cover"
            sizes="(min-width: 1024px) 280px, 45vw"
          />
          <FeaturedBadges product={product} discount={discount} />
        </Link>
        <div className="flex min-w-0 flex-1 flex-col justify-center px-4 py-4 sm:px-5">
          <p className="text-[11px] italic text-[#4A0E1A]/75">{label}</p>
          <Link to={`/product/${product.slug}`}>
            <h3 className="mt-1 line-clamp-2 font-serif text-base font-semibold leading-snug text-[#4A0E1A] transition hover:text-[#A6094D] sm:text-lg">
              {name}
            </h3>
          </Link>
          {price > 0 ? (
            <p className="mt-2 text-sm font-bold text-[#4A0E1A] sm:text-base">
              {formatBDT(price)}
            </p>
          ) : null}
          <button
            type="button"
            onClick={handleCart}
            disabled={outOfStock || adding}
            className={cn(
              'mt-3 inline-flex h-9 w-fit items-center gap-2 rounded-full px-4 text-xs font-semibold transition',
              outOfStock
                ? 'cursor-not-allowed bg-[#E5E5E5] text-[#9A8A92]'
                : added
                  ? 'bg-[#16A34A] text-white'
                  : 'bg-[#4A0E1A] text-white hover:bg-[#6B1528]',
            )}
          >
            {added ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <ShoppingCart className="h-3.5 w-3.5" strokeWidth={1.75} />
            )}
            {cartLabel}
          </button>
        </div>
      </article>
    )
  }

  if (variant === 'compact') {
    return (
      <article
        className={cn(
          'group flex min-h-0 flex-col overflow-hidden rounded-xl bg-white shadow-sm',
          className,
        )}
      >
        <Link
          to={`/product/${product.slug}`}
          className="relative min-h-0 flex-[1.15] overflow-hidden bg-[#E8D5C4]"
        >
          <ProductImage
            product={product}
            alt={name}
            className="h-full w-full"
            imgClassName="object-cover object-center transition duration-700 group-hover:scale-[1.03]"
            objectFit="cover"
            sizes="(min-width: 1024px) 200px, 45vw"
          />
          <FeaturedBadges product={product} discount={discount} />
        </Link>
        <div className="flex shrink-0 items-end justify-between gap-2 px-3 py-2.5">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] italic text-[#4A0E1A]/70">{label}</p>
            <Link to={`/product/${product.slug}`}>
              <h3 className="mt-0.5 line-clamp-2 font-serif text-[13px] font-semibold leading-snug text-[#4A0E1A] transition hover:text-[#A6094D]">
                {name}
              </h3>
            </Link>
            {price > 0 ? (
              <p className="mt-1 text-xs font-bold text-[#4A0E1A]">{formatBDT(price)}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={handleCart}
            disabled={outOfStock || adding}
            aria-label={cartLabel}
            className={cn(
              'flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition',
              outOfStock
                ? 'cursor-not-allowed bg-[#E5E5E5] text-[#9A8A92]'
                : added
                  ? 'bg-[#16A34A] text-white'
                  : 'bg-[#4A0E1A] text-white hover:bg-[#6B1528]',
            )}
          >
            {added ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <ShoppingCart className="h-3.5 w-3.5" strokeWidth={1.75} />
            )}
          </button>
        </div>
      </article>
    )
  }

  // Hero — tall left card with dark content panel
  return (
    <article
      className={cn(
        'group flex min-h-0 flex-col overflow-hidden rounded-xl bg-[#3A0B15] shadow-sm',
        className,
      )}
    >
      <Link
        to={`/product/${product.slug}`}
        className="relative min-h-0 flex-[1.35] overflow-hidden bg-[#2A0810]"
      >
        <ProductImage
          product={product}
          alt={name}
          className="h-full w-full"
          imgClassName="object-cover object-center transition duration-700 group-hover:scale-[1.03]"
          objectFit="cover"
          sizes="(min-width: 1024px) 360px, 90vw"
        />
        <FeaturedBadges product={product} discount={discount} />
      </Link>
      <div className="shrink-0 px-4 py-4 sm:px-5 sm:py-5">
        <p className="text-[11px] italic text-[#D4AF37]">{label}</p>
        <Link to={`/product/${product.slug}`}>
          <h3 className="mt-1.5 line-clamp-2 font-serif text-lg font-semibold leading-snug text-white transition hover:text-[#F3D77C] sm:text-xl">
            {name}
          </h3>
        </Link>
        {price > 0 ? (
          <p className="mt-2 text-base font-bold text-[#D4AF37]">{formatBDT(price)}</p>
        ) : null}
        <button
          type="button"
          onClick={handleCart}
          disabled={outOfStock || adding}
          className={cn(
            'mt-3.5 inline-flex h-10 w-full items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold transition sm:w-auto',
            outOfStock
              ? 'cursor-not-allowed bg-white/20 text-white/50'
              : added
                ? 'bg-[#16A34A] text-white'
                : 'bg-[#C4A574] text-[#2D070F] hover:bg-[#D4AF37]',
          )}
        >
          {added ? (
            <Check className="h-4 w-4" />
          ) : (
            <ShoppingCart className="h-4 w-4" strokeWidth={1.75} />
          )}
          {cartLabel}
        </button>
      </div>
    </article>
  )
}

/**
 * Editorial featured grid matching the "This week's edit" reference:
 * tall hero left + wide card top-right + two compact cards bottom-right.
 */
export function FeaturedItemsEdit({
  products,
  title = "This week's edit",
  description = 'Four handpicked pieces, refreshed every week.',
}: FeaturedItemsEditProps) {
  const items = products.slice(0, 4)
  if (items.length < 2) return null

  const [hero, wide, compactA, compactB] = [items[0], items[1], items[2], items[3]]
  const titleParts = title.trim().split(/\s+/)
  const titleLead =
    titleParts.length > 1 ? titleParts.slice(0, -1).join(' ') : title.trim()
  const titleTail = titleParts.length > 1 ? titleParts[titleParts.length - 1] : ''

  return (
    <section className="bg-[#4A0E1A] py-8 sm:py-10 lg:py-12" aria-label="Featured items">
      <div className="sf-container max-w-[1100px]">
        <div className="mb-6 flex flex-col gap-4 sm:mb-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[#D4AF37] sm:text-[11px]">
              Issue of the week
            </p>
            <h2 className="mt-2 font-serif text-3xl font-semibold leading-[1.05] text-white sm:text-4xl lg:text-5xl">
              {titleTail ? (
                <>
                  {titleLead}
                  <br />
                  <em className="italic font-medium">{titleTail}</em>
                </>
              ) : (
                titleLead
              )}
            </h2>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-3 lg:max-w-sm lg:flex-col lg:items-end lg:text-right">
            <p className="max-w-xs text-sm leading-relaxed text-white/75">{description}</p>
            <Link
              to="/shop"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#C4A574] px-4 py-2 text-sm font-semibold text-[#2D070F] transition hover:bg-[#D4AF37]"
            >
              View all <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </div>

        {/* Mobile / tablet */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:hidden">
          {items.map((product, index) => (
            <FeaturedTile
              key={product.id}
              product={product}
              index={index}
              variant={index === 0 ? 'hero' : index === 1 ? 'wide' : 'compact'}
              className={index === 0 ? 'min-h-[420px] sm:col-span-2 sm:min-h-[380px]' : 'min-h-[280px]'}
            />
          ))}
        </div>

        {/* Desktop editorial grid */}
        <div className="hidden h-[560px] gap-3 lg:grid lg:grid-cols-12 xl:h-[600px]">
          <div className="min-h-0 lg:col-span-5">
            {hero ? (
              <FeaturedTile product={hero} index={0} variant="hero" className="h-full" />
            ) : null}
          </div>

          <div className="flex min-h-0 flex-col gap-3 lg:col-span-7">
            <div className="min-h-0 flex-[1.05]">
              {wide ? (
                <FeaturedTile product={wide} index={1} variant="wide" className="h-full" />
              ) : null}
            </div>
            <div className="grid min-h-0 flex-1 grid-cols-2 gap-3">
              {compactA ? (
                <FeaturedTile
                  product={compactA}
                  index={2}
                  variant="compact"
                  className="h-full"
                />
              ) : null}
              {compactB ? (
                <FeaturedTile
                  product={compactB}
                  index={3}
                  variant="compact"
                  className="h-full"
                />
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
