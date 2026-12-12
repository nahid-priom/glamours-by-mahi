import { Link } from 'react-router-dom'
import { ArrowRight, Heart, ShoppingCart } from 'lucide-react'
import { formatBDT } from '@/lib/format'
import { ProductImage } from '@/components/common/ProductImage'
import { cn } from '@/lib/utils'
import type { StorefrontProduct } from '../storefront.types'
import { useCart } from '../cart.context'
import { getDisplayStock } from '../utils/product-display'
import { useProductBadges } from '../hooks/useProductBadges'
import {
  getCardCategory,
  getCardPrice,
  getCardProductName,
  getProductDiscount,
} from './product-card.utils'
import { mahiBanners } from '../lib/mahi-assets'

interface LimitedCollectionProps {
  products: StorefrontProduct[]
}

function EditProductCard({ product }: { product: StorefrontProduct }) {
  const { toggleWishlist, isWishlisted } = useCart()
  const wishlisted = isWishlisted(product.id)
  const outOfStock = getDisplayStock(product) <= 0
  const price = getCardPrice(product)
  const discount = getProductDiscount(product)
  const badges = useProductBadges(product.id)

  return (
    <article className="flex h-full min-w-0 flex-col overflow-hidden rounded-xl border border-white/10 bg-[#3A121C]/95">
      <div className="relative aspect-[4/3] overflow-hidden bg-[#2A0C14]">
        <Link to={`/product/${product.slug}`} className="block h-full w-full">
          <ProductImage
            product={product}
            alt={getCardProductName(product)}
            className="h-full w-full"
            imgClassName="object-cover object-center transition duration-500 hover:scale-105"
            objectFit="cover"
            sizes="(min-width: 1024px) 18vw, 45vw"
          />
        </Link>

        <div className="absolute left-1.5 top-1.5 flex max-w-[calc(100%-2.5rem)] flex-wrap gap-1">
          {badges.map((badge) => (
            <span
              key={badge.id}
              className="rounded-full px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide"
              style={{ backgroundColor: badge.bgColor, color: badge.textColor }}
            >
              {badge.label}
            </span>
          ))}
          {discount > 0 ? (
            <span className="rounded-full bg-[#FF477E] px-1.5 py-0.5 text-[8px] font-bold text-white">
              -{discount}%
            </span>
          ) : null}
          {outOfStock ? (
            <span className="rounded-full bg-black/75 px-1.5 py-0.5 text-[8px] font-bold uppercase text-white/90">
              Sold out
            </span>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => toggleWishlist(product.id, product.slug)}
          className="absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-[#2A0C14]/85 text-[#FF477E] backdrop-blur transition hover:bg-[#4A0E1A]"
          aria-label="Wishlist"
        >
          <Heart className={cn('h-3 w-3', wishlisted && 'fill-current')} />
        </button>
      </div>

      <div className="flex flex-1 flex-col gap-0.5 p-2 sm:p-2.5">
        <Link to={`/product/${product.slug}`}>
          <h4 className="line-clamp-1 text-[11px] font-semibold leading-snug text-white hover:text-[#F3D77C] sm:text-xs">
            {getCardProductName(product)}
          </h4>
        </Link>
        <p className="truncate text-[9px] capitalize text-white/45">
          {getCardCategory(product).toLowerCase()}
        </p>

        {price > 0 ? (
          <p className="font-serif text-xs font-semibold text-[#F3D77C] sm:text-sm">
            {formatBDT(price)}
          </p>
        ) : (
          <p className="text-[10px] text-white/40">Price unavailable</p>
        )}

        <Link
          to={`/product/${product.slug}`}
          className="mt-auto flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-[#D4AF37] text-[10px] font-semibold text-[#2D070F] transition hover:bg-[#F3D77C]"
        >
          <ShoppingCart className="h-3.5 w-3.5" strokeWidth={1.75} />
          Shop Now
        </Link>
      </div>
    </article>
  )
}

/**
 * Left banner sits flush beside 2×2 cards (same height).
 * Title sits over the cards column so it does not open a gap vs the banner.
 */
export function LimitedCollection({ products }: LimitedCollectionProps) {
  const featured = products.slice(0, 4)

  return (
    <section
      className="relative overflow-hidden bg-[#1A080E] py-5 text-white sm:py-6"
      aria-label="Limited edition collection"
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-50"
        style={{
          background:
            'radial-gradient(80% 55% at 12% 40%, rgba(74,14,26,0.5) 0%, transparent 55%)',
        }}
        aria-hidden
      />

      <div className="sf-container relative z-[1] max-w-[1440px]">
        <div className="grid items-stretch gap-3 lg:grid-cols-12 lg:gap-3">
          {/* Left: image + copy + button — height matches cards column */}
          <div className="relative min-h-[240px] overflow-hidden rounded-2xl sm:min-h-[260px] lg:col-span-5 lg:min-h-0">
            <img
              src={mahiBanners.heroSlideLuxury}
              alt="The Midnight Edit — limited luxury collection"
              className="absolute inset-0 h-full w-full object-cover object-[72%_center]"
              loading="lazy"
              decoding="async"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(115deg, rgba(26,8,14,0.92) 0%, rgba(26,8,14,0.55) 48%, rgba(26,8,14,0.2) 100%), linear-gradient(to top, rgba(26,8,14,0.75) 0%, transparent 55%)',
              }}
              aria-hidden
            />
            <div className="absolute inset-0 flex flex-col justify-end p-4 sm:p-5">
              <span className="inline-flex w-fit rounded-full border border-[#D4AF37]/70 px-2.5 py-0.5 text-[8px] font-semibold uppercase tracking-[0.2em] text-[#F3D77C]">
                Limited Edition
              </span>
              <h2 className="mt-2 font-serif text-2xl font-semibold leading-tight text-white sm:text-[1.65rem]">
                The Midnight Edit
              </h2>
              <p className="mt-1 font-serif text-xs italic text-[#D4AF37] sm:text-sm">
                Only 50 pieces worldwide.
              </p>
              <Link
                to="/category/new-arrival"
                className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-bold text-[#2D070F] transition hover:brightness-105"
                style={{
                  background: 'linear-gradient(135deg, #F8D580 0%, #D4AF37 48%, #BB9546 100%)',
                }}
              >
                Explore Collection <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            </div>
          </div>

          {/* Right: compact title above cards — banner height matches this whole column */}
          <div className="flex flex-col lg:col-span-7">
            <div className="mb-2 flex items-end justify-between gap-2">
              <div>
                <p className="text-[8px] font-semibold uppercase tracking-[0.24em] text-[#D4AF37]">
                  Curated Selection
                </p>
                <h3 className="mt-0.5 font-serif text-base leading-tight text-white sm:text-lg">
                  Featured from the Edit
                </h3>
              </div>
              <Link
                to="/shop"
                className="inline-flex shrink-0 items-center gap-0.5 text-[10px] font-semibold text-[#D4AF37] hover:text-[#F3D77C] sm:text-xs"
              >
                View all <ArrowRight className="h-3 w-3" aria-hidden />
              </Link>
            </div>

            <div className="grid flex-1 grid-cols-2 gap-2.5 sm:gap-3">
              {featured.map((product) => (
                <EditProductCard key={product.id} product={product} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
