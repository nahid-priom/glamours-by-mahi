import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { mahiBanners, mahiDecor, HOME_SIDE_PROMOS } from '../lib/mahi-assets'

const AUTOPLAY_MS = 6500

/** Temporary: all slides share the same luxury banner + brand copy */
const LUXURY_SLIDE = {
  src: mahiBanners.heroSlideLuxury,
  alt: 'Glamorous Gallery by Mahi luxury beauty collection',
  position: 'center center',
  kind: 'brand' as const,
}

const SLIDES = [
  { id: 'luxury-1', ...LUXURY_SLIDE },
  { id: 'luxury-2', ...LUXURY_SLIDE },
  { id: 'luxury-3', ...LUXURY_SLIDE },
] as const

function BrandLeftCopy() {
  return (
    <div className="relative z-10 flex h-full w-full flex-col items-center justify-center px-4 py-5 text-center sm:px-6 lg:px-8">
      <img src={mahiDecor.goldCrown} alt="" className="mb-2 h-7 w-7 drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)] sm:mb-2.5 sm:h-9 sm:w-9" aria-hidden />
      <div className="flex items-center gap-2 sm:gap-3">
        <span className="h-px w-4 bg-[#D4AF37]/80 sm:w-6" aria-hidden />
        <p className="text-[9px] font-semibold uppercase tracking-[0.26em] text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.55)] sm:text-[11px]">
          Glamorous Gallery By
        </p>
        <span className="h-px w-4 bg-[#D4AF37]/80 sm:w-6" aria-hidden />
      </div>
      <h1 className="mt-1 font-serif text-[2.1rem] font-bold tracking-[0.2em] text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.55)] sm:text-4xl lg:text-[3.1rem]">
        MAHI
      </h1>
      <p className="mt-1 font-serif text-[15px] italic text-[#F3D77C] drop-shadow-[0_2px_8px_rgba(0,0,0,0.5)] sm:text-lg lg:text-xl">
        Luxury Beauty Collection
      </p>
      <img src={mahiDecor.goldDivider} alt="" className="mt-2 h-2 w-20 object-contain opacity-90 sm:mt-2.5 sm:h-2.5 sm:w-28" aria-hidden />
      <p className="mt-2 max-w-[230px] text-[11px] leading-relaxed text-white/90 drop-shadow-[0_2px_6px_rgba(0,0,0,0.5)] sm:max-w-[260px] sm:text-[12px]">
        Premium Beauty, Skincare &amp; Wellness Products for Your Everyday Elegance
      </p>
      <Link
        to="/shop"
        className="mt-3.5 inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-bold text-[#2D070F] shadow-[0_8px_22px_-8px_rgba(212,175,55,0.9)] transition hover:scale-[1.03] hover:brightness-105 sm:mt-4 sm:px-7 sm:py-2.5 sm:text-[15px]"
        style={{ background: 'linear-gradient(135deg, #F8D580 0%, #D4AF37 48%, #BB9546 100%)' }}
      >
        Shop Now <ArrowRight className="h-4 w-4" aria-hidden />
      </Link>
    </div>
  )
}

/** Gemini image (2) — Hot Selling Items + See Now */
function HotSellingCopy({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={cn(
        'relative z-10 flex h-full w-full flex-col items-center justify-center text-center',
        compact ? 'px-3 py-3' : 'px-5 py-6 sm:px-8',
      )}
    >
      <img
        src={mahiDecor.goldCrown}
        alt=""
        className={cn('drop-shadow', compact ? 'mb-1.5 h-7 w-7' : 'mb-2.5 h-8 w-8 sm:h-9 sm:w-9')}
        aria-hidden
      />
      <h2
        className={cn(
          'font-serif font-bold uppercase tracking-[0.06em] text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.55)] whitespace-nowrap',
          compact ? 'text-[15px] leading-none sm:text-base lg:text-lg' : 'text-2xl sm:text-3xl lg:text-4xl',
        )}
      >
        Hot Selling Items
      </h2>
      <Link
        to="/category/best-seller"
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full font-bold text-[#2D070F] shadow-md transition hover:scale-[1.03] hover:brightness-105',
          compact ? 'mt-2 px-4 py-1.5 text-[13px]' : 'mt-4 px-6 py-2.5 text-[15px] sm:mt-5 sm:px-7 sm:text-base',
        )}
        style={{ background: 'linear-gradient(135deg, #F8D580 0%, #D4AF37 48%, #BB9546 100%)' }}
        onClick={(e) => e.stopPropagation()}
      >
        See Now <ArrowRight className={cn(compact ? 'h-3.5 w-3.5' : 'h-4 w-4')} aria-hidden />
      </Link>
    </div>
  )
}

/** Gemini image (3) — New Arrivals + See Now (gold title, burgundy outlined button) */
function NewArrivalsCopy({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={cn(
        'relative z-10 flex h-full w-full flex-col items-center justify-center text-center',
        compact ? 'px-3 py-3' : 'px-5 py-6 sm:px-8',
      )}
    >
      <img
        src={mahiDecor.goldCrown}
        alt=""
        className={cn('drop-shadow', compact ? 'mb-1.5 h-7 w-7' : 'mb-2.5 h-8 w-8 sm:h-9 sm:w-9')}
        aria-hidden
      />
      <h2
        className={cn(
          'font-serif font-bold uppercase tracking-[0.08em] text-[#F3D77C] drop-shadow-[0_2px_8px_rgba(0,0,0,0.55)]',
          compact ? 'text-lg leading-tight sm:text-xl' : 'text-2xl sm:text-3xl lg:text-4xl',
        )}
      >
        New Arrivals
      </h2>
      <div className={cn('flex items-center gap-2', compact ? 'mt-1' : 'mt-2')}>
        <span className="h-px w-5 bg-[#D4AF37]/70" aria-hidden />
        <span className="text-[11px] text-white/80 sm:text-xs">Fresh picks</span>
        <span className="h-px w-5 bg-[#D4AF37]/70" aria-hidden />
      </div>
      <Link
        to="/category/new-arrival"
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37] bg-[#4A0E1A]/85 font-bold text-white transition hover:bg-[#4A0E1A] hover:scale-[1.03]',
          compact ? 'mt-2 px-4 py-1.5 text-[13px]' : 'mt-4 px-6 py-2.5 text-[15px] sm:mt-5 sm:px-7 sm:text-base',
        )}
        onClick={(e) => e.stopPropagation()}
      >
        See Now <ArrowRight className={cn(compact ? 'h-3.5 w-3.5' : 'h-4 w-4')} aria-hidden />
      </Link>
    </div>
  )
}

function MainHeroCarousel() {
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  const count = SLIDES.length

  useEffect(() => {
    if (count <= 1 || paused) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const id = window.setInterval(() => {
      if (document.hidden) return
      setActive((prev) => (prev + 1) % count)
    }, AUTOPLAY_MS)
    return () => window.clearInterval(id)
  }, [count, paused])

  return (
    <div
      className="relative h-full overflow-hidden rounded-2xl bg-[#4A0E1A] shadow-sm ring-1 ring-black/5"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-roledescription="carousel"
      aria-label="Homepage hero"
    >
      <div
        className="flex h-full w-full transition-transform duration-500 ease-out"
        style={{ transform: `translateX(${-active * 100}%)` }}
      >
        {SLIDES.map((slide) => (
          <div key={slide.id} className="relative h-full w-full shrink-0">
            <img
              src={slide.src}
              alt={slide.alt}
              className="absolute inset-0 h-full w-full object-cover"
              style={{ objectPosition: slide.position }}
              loading={slide.id === 'luxury-1' ? 'eager' : 'lazy'}
              fetchPriority={slide.id === 'luxury-1' ? 'high' : 'auto'}
              decoding="async"
              draggable={false}
            />

            <div className="absolute inset-y-0 left-0 z-10 flex w-[42%] sm:w-[38%] lg:w-[34%]">
              <BrandLeftCopy />
            </div>
          </div>
        ))}
      </div>

      <div className="absolute bottom-3 left-4 z-20 flex gap-1.5 sm:bottom-4 sm:left-5">
        {SLIDES.map((slide, index) => (
          <button
            key={slide.id}
            type="button"
            aria-label={`Go to slide ${index + 1}`}
            aria-current={index === active}
            onClick={() => setActive(index)}
            className={cn(
              'h-2.5 w-2.5 rounded-full transition-all',
              index === active
                ? 'bg-white ring-2 ring-[#FF477E] ring-offset-1 ring-offset-[#4A0E1A]'
                : 'bg-white/70 hover:bg-white',
            )}
          />
        ))}
      </div>
    </div>
  )
}

function SidePromoCard({ promo }: { promo: (typeof HOME_SIDE_PROMOS)[number] }) {
  if (promo.variant === 'overlay-hot' || promo.variant === 'overlay-new') {
    return (
      <Link
        to={promo.to}
        className="group relative block min-h-[110px] flex-1 overflow-hidden rounded-2xl bg-[#4A0E1A] shadow-sm ring-1 ring-black/5 transition duration-300 hover:shadow-md lg:min-h-0"
        aria-label={promo.title}
      >
        <img
          src={promo.image}
          alt={promo.title}
          className="absolute inset-0 h-full w-full object-cover object-right transition duration-500 group-hover:scale-[1.03]"
          loading="lazy"
          decoding="async"
        />
        <div className="absolute inset-y-0 left-0 z-10 flex w-[55%] sm:w-[50%]">
          {promo.variant === 'overlay-hot' ? <HotSellingCopy compact /> : <NewArrivalsCopy compact />}
        </div>
      </Link>
    )
  }

  return (
    <Link
      to={promo.to}
      className="group relative block min-h-0 flex-1 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5 transition duration-300 hover:shadow-md"
      aria-label={promo.title}
    >
      <img
        src={promo.image}
        alt={promo.title}
        className="hidden h-full w-full object-cover object-left transition duration-500 group-hover:scale-[1.02] sm:block"
        loading="lazy"
        decoding="async"
      />
      <img
        src={promo.mobileImage}
        alt=""
        className="h-full w-full object-cover object-center sm:hidden"
        aria-hidden
        loading="lazy"
        decoding="async"
      />
    </Link>
  )
}

export function HomeHeroShowcase() {
  return (
    <section className="bg-white pt-6 sm:pt-8 lg:pt-10" aria-label="Featured promotions">
      <div className="sf-container max-w-[1440px]">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.75fr)_minmax(280px,0.9fr)] lg:gap-4 lg:items-stretch">
          <div className="aspect-[16/6] min-h-[220px] sm:min-h-[280px] lg:aspect-auto lg:h-[380px] xl:h-[420px]">
            <MainHeroCarousel />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:h-[160px] lg:flex lg:h-[380px] lg:flex-col xl:h-[420px]">
            {HOME_SIDE_PROMOS.map((promo) => (
              <SidePromoCard key={promo.id} promo={promo} />
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
