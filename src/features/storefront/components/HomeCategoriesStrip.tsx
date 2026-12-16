import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { PRODUCT_PLACEHOLDER } from '@/lib/images/image-utils'
import { categoryShopUrl } from '../lib/category-links'
import { usePublicStorefrontCategories } from '../hooks/usePublicStorefrontCategories'
import { CategoryImage } from './CategoryImage'

const GAP_PX = 8

/**
 * How many complete category cards fit in the track — never a clipped card.
 * Slot floor stays >= circle diameter (88px mobile / 104px sm+) so images
 * and labels remain fully visible; cards then grow evenly to fill the row.
 */
function categoryCardsPerView(trackWidth: number) {
  if (trackWidth <= 0) return 2
  const minSlot = trackWidth < 640 ? 96 : trackWidth < 1024 ? 112 : 120
  const count = Math.floor((trackWidth + GAP_PX) / (minSlot + GAP_PX))
  return Math.max(1, count)
}

/**
 * Homepage category carousel — all public storefront-eligible categories.
 *
 * Does NOT reuse Navbar menu-categories (show_in_menu subset).
 * Shares Shop filter master dataset (`shop-filter-categories`).
 * No product counts. Empty categories remain visible and navigable.
 */
export function HomeCategoriesStrip() {
  const {
    data: categories = [],
    isPending: categoriesPending,
    isError: categoriesError,
    refetch: refetchCategories,
  } = usePublicStorefrontCategories()

  const { data: homepage, isPending: homepagePending } = useQuery({
    queryKey: ['storefront', 'public-homepage'],
    queryFn: async () => {
      const { homepageService } = await import(
        '@/features/website-settings/services/homepage.service'
      )
      return homepageService.fetchPublic()
    },
    staleTime: 5 * 60_000,
  })

  const trackRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const [perView, setPerView] = useState(6)
  const [canPrev, setCanPrev] = useState(false)
  const [canNext, setCanNext] = useState(false)

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    const max = el.scrollWidth - el.clientWidth
    setCanPrev(el.scrollLeft > 4)
    setCanNext(el.scrollLeft < max - 4)
  }, [])

  const measurePerView = useCallback(() => {
    const width = trackRef.current?.clientWidth ?? 0
    const next = categoryCardsPerView(width)
    setPerView((prev) => (prev === next ? prev : next))
    requestAnimationFrame(() => {
      const el = scrollRef.current
      if (!el) return
      // Keep scroll aligned to whole cards after width / perView changes
      const card = el.querySelector<HTMLElement>('[data-category-card]')
      if (card) {
        const step = card.offsetWidth + GAP_PX
        if (step > 0) {
          const aligned = Math.round(el.scrollLeft / step) * step
          if (Math.abs(aligned - el.scrollLeft) > 1) {
            el.scrollLeft = Math.min(aligned, el.scrollWidth - el.clientWidth)
          }
        }
      }
      updateScrollState()
    })
  }, [updateScrollState])

  useEffect(() => {
    measurePerView()
    const track = trackRef.current
    if (!track || typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measurePerView)
      return () => window.removeEventListener('resize', measurePerView)
    }
    const ro = new ResizeObserver(() => measurePerView())
    ro.observe(track)
    return () => ro.disconnect()
  }, [measurePerView, categories.length, categoriesPending])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    updateScrollState()
    el.addEventListener('scroll', updateScrollState, { passive: true })
    return () => el.removeEventListener('scroll', updateScrollState)
  }, [updateScrollState, categories.length, perView])

  const scrollByCard = (dir: number) => {
    const el = scrollRef.current
    if (!el) return
    const card = el.querySelector<HTMLElement>('[data-category-card]')
    const step = card ? card.offsetWidth + GAP_PX : el.clientWidth
    el.scrollBy({ left: dir * step, behavior: 'smooth' })
  }

  if (homepage && !homepage.categoriesEnabled) return null

  const loading =
    categoriesPending || (homepagePending && categories.length === 0)
  const title = homepage?.categoriesTitle?.trim() || 'Shop by Category'
  // Always reserve arrow slots on md+ so track width (and perView) stay stable
  const showArrows = loading || categories.length > 0

  if (categoriesError && categories.length === 0) {
    return (
      <section
        className="mt-6 border-y border-[#FFE4ED] bg-[#FFF5F8] py-6 sm:mt-10 sm:py-8"
        aria-label="Shop by categories"
      >
        <div className="sf-container max-w-[1440px] text-center">
          <p className="text-sm text-[#71616A]">Categories couldn&apos;t load right now.</p>
          <button
            type="button"
            onClick={() => void refetchCategories()}
            className="mt-3 inline-flex rounded-full border border-[#FF477E] bg-white px-4 py-2 text-sm font-semibold text-[#FF477E]"
          >
            Retry
          </button>
        </div>
      </section>
    )
  }

  if (!loading && categories.length === 0) return null

  return (
    <section
      className="mt-6 border-y border-[#FFE4ED] bg-[#FFF5F8] py-6 sm:mt-10 sm:py-8 lg:mt-12"
      aria-label="Shop by categories"
    >
      <div className="sf-container max-w-[1440px]">
        <div className="mb-4 flex items-end justify-between gap-3 sm:mb-5">
          <h2 className="font-serif text-2xl font-semibold text-[#4A0E1A] sm:text-3xl">
            {title}
          </h2>
          <Link
            to="/shop"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#FF477E] bg-white px-4 py-2 text-sm font-semibold text-[#FF477E] shadow-sm transition hover:bg-[#FFF0F5] hover:text-[#A6094D]"
          >
            View All <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {showArrows ? (
            <button
              type="button"
              onClick={() => scrollByCard(-1)}
              disabled={loading || !canPrev}
              className={cn(
                'hidden h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#FFC6D8] bg-white text-[#A6094D] transition',
                'hover:border-[#FF477E] hover:bg-[#FFE4ED] disabled:pointer-events-none disabled:opacity-35',
                'md:flex',
              )}
              aria-label="Previous categories"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          ) : null}

          {/* overflow-hidden clips any sub-pixel peek; card widths fill exactly N slots */}
          <div ref={trackRef} className="min-w-0 flex-1 overflow-hidden">
            <div
              ref={scrollRef}
              className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain scroll-smooth pb-1 scrollbar-hide"
              style={{
                gap: GAP_PX,
                WebkitOverflowScrolling: 'touch',
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft') {
                  e.preventDefault()
                  scrollByCard(-1)
                } else if (e.key === 'ArrowRight') {
                  e.preventDefault()
                  scrollByCard(1)
                }
              }}
              role="list"
              tabIndex={0}
              aria-label="Category carousel"
            >
              {(loading
                ? Array.from({ length: Math.max(perView, 8) }).map((_, i) => ({
                    id: `sk-${i}`,
                  }))
                : categories
              ).map((item, index) => {
                const cardStyle = {
                  width: `calc((100% - ${(perView - 1) * GAP_PX}px) / ${perView})`,
                } as const

                if (loading || !('name' in item)) {
                  return (
                    <div
                      key={item.id}
                      data-category-card
                      className="flex shrink-0 snap-start flex-col items-center"
                      style={cardStyle}
                    >
                      <div className="h-[88px] w-[88px] animate-pulse rounded-full bg-[#FFE4ED] sm:h-[104px] sm:w-[104px]" />
                      <div className="mt-3 h-3 w-16 animate-pulse rounded bg-[#FFE4ED]" />
                    </div>
                  )
                }

                const cat = item as (typeof categories)[number]
                const href = categoryShopUrl(cat.slug)
                const imageSrc = cat.imageUrl || PRODUCT_PLACEHOLDER

                return (
                  <Link
                    key={cat.id}
                    to={href}
                    data-category-card
                    role="listitem"
                    className="group flex shrink-0 snap-start flex-col items-center text-center"
                    style={cardStyle}
                  >
                    <div className="overflow-hidden rounded-full shadow-[0_8px_24px_-12px_rgba(74,14,26,0.35)] ring-1 ring-[#FFC6D8] transition duration-300 group-hover:-translate-y-0.5 group-hover:shadow-[0_12px_28px_-12px_rgba(74,14,26,0.4)]">
                      <CategoryImage
                        src={imageSrc}
                        alt={cat.name}
                        loading={index < perView ? 'eager' : 'lazy'}
                        className="h-[88px] w-[88px] rounded-full sm:h-[104px] sm:w-[104px]"
                        imgClassName="object-cover transition duration-500 group-hover:scale-105"
                      />
                    </div>
                    <h3 className="mt-3 w-full px-1 line-clamp-2 text-sm font-bold text-[#4A0E1A] sm:text-[15px]">
                      {cat.name}
                    </h3>
                  </Link>
                )
              })}
            </div>
          </div>

          {showArrows ? (
            <button
              type="button"
              onClick={() => scrollByCard(1)}
              disabled={loading || !canNext}
              className={cn(
                'hidden h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#FFC6D8] bg-white text-[#A6094D] transition',
                'hover:border-[#FF477E] hover:bg-[#FFE4ED] disabled:pointer-events-none disabled:opacity-35',
                'md:flex',
              )}
              aria-label="Next categories"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          ) : null}
        </div>
      </div>
    </section>
  )
}
