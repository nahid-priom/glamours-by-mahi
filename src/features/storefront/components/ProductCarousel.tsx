import { useRef, useEffect, useState, useCallback } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { StorefrontProduct } from '../storefront.types'
import { ProductCard } from './ProductCard'
import { cn } from '@/lib/utils'

interface ProductCarouselProps {
  products: StorefrontProduct[]
  title?: string
  subtitle?: string
  autoScroll?: boolean
  cardClassName?: string
  /** Eager-load the first N card images (never fetchPriority=high — hero owns LCP). */
  eagerImageCount?: number
}

const GAP_PX = 16

/** How many full cards fit at each breakpoint (no half-cut card). */
function cardsPerView(width: number) {
  if (width < 640) return 2
  if (width < 768) return 3
  if (width < 1024) return 4
  if (width < 1280) return 5
  return 6
}

export function ProductCarousel({
  products,
  title,
  subtitle,
  autoScroll = false,
  cardClassName,
  eagerImageCount = 0,
}: ProductCarouselProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const [perView, setPerView] = useState(5)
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
    const w = trackRef.current?.clientWidth ?? 0
    const next = cardsPerView(w > 0 ? w : window.innerWidth)
    setPerView((prev) => (prev === next ? prev : next))
    requestAnimationFrame(() => {
      const el = scrollRef.current
      if (!el) return
      // Keep scroll aligned to whole cards after width / perView changes
      const card = el.querySelector<HTMLElement>('[data-carousel-card]')
      if (card) {
        const step = card.offsetWidth + GAP_PX
        if (step > 0) {
          const aligned = Math.round(el.scrollLeft / step) * step
          if (Math.abs(aligned - el.scrollLeft) > 1) {
            el.scrollLeft = Math.min(aligned, Math.max(0, el.scrollWidth - el.clientWidth))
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
  }, [measurePerView, products.length])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    updateScrollState()
    el.addEventListener('scroll', updateScrollState, { passive: true })
    return () => el.removeEventListener('scroll', updateScrollState)
  }, [updateScrollState, products.length, perView])

  useEffect(() => {
    if (!autoScroll || !scrollRef.current) return
    const el = scrollRef.current
    const id = setInterval(() => {
      const max = el.scrollWidth - el.clientWidth
      if (el.scrollLeft >= max - 4) {
        el.scrollTo({ left: 0, behavior: 'smooth' })
      } else {
        const card = el.querySelector<HTMLElement>('[data-carousel-card]')
        const step = card ? card.offsetWidth + GAP_PX : el.clientWidth * 0.85
        el.scrollBy({ left: step, behavior: 'smooth' })
      }
    }, 4000)
    return () => clearInterval(id)
  }, [autoScroll, products.length, perView])

  const scroll = (dir: number) => {
    const el = scrollRef.current
    if (!el) return
    const card = el.querySelector<HTMLElement>('[data-carousel-card]')
    const step = card ? card.offsetWidth + GAP_PX : el.clientWidth * 0.85
    el.scrollBy({ left: dir * step, behavior: 'smooth' })
  }

  if (products.length === 0) return null

  return (
    <div>
      {(title || subtitle) && (
        <div className="mb-8">
          {subtitle && (
            <p className="text-[11px] uppercase tracking-[0.3em] text-[#6B7280]">{subtitle}</p>
          )}
          {title && (
            <h2 className="mt-2 font-serif text-3xl text-[#22171C] sm:text-4xl">{title}</h2>
          )}
        </div>
      )}

      {/* Desktop: arrows in side gutters (not over cards). Mobile: swipe only, no arrows. */}
      <div className="flex items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={() => scroll(-1)}
          disabled={!canPrev}
          className={cn(
            'hidden h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#FFC6D8] bg-[#FFF5F8] text-[#A6094D] transition',
            'hover:border-[#FF477E] hover:bg-[#FFE4ED] disabled:pointer-events-none disabled:opacity-35',
            'md:flex',
          )}
          aria-label="Previous"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        <div ref={trackRef} className="min-w-0 flex-1 overflow-hidden">
          <div
            ref={scrollRef}
            className="flex snap-x snap-mandatory overflow-x-auto scroll-smooth pb-1 scrollbar-hide [-webkit-overflow-scrolling:touch]"
            style={{ gap: GAP_PX }}
          >
            {products.map((p, index) => (
              <div
                key={p.id}
                data-carousel-card
                className={cn('shrink-0 snap-start', cardClassName)}
                style={{
                  // Exact fit: N full cards + (N-1) gaps — never a half-cut card
                  width: `calc((100% - ${(perView - 1) * GAP_PX}px) / ${perView})`,
                }}
              >
                <ProductCard
                  product={p}
                  className="h-full w-full"
                  imageLoading={index < eagerImageCount ? 'eager' : 'lazy'}
                />
              </div>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => scroll(1)}
          disabled={!canNext}
          className={cn(
            'hidden h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#FFC6D8] bg-[#FFF5F8] text-[#A6094D] transition',
            'hover:border-[#FF477E] hover:bg-[#FFE4ED] disabled:pointer-events-none disabled:opacity-35',
            'md:flex',
          )}
          aria-label="Next"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
    </div>
  )
}
