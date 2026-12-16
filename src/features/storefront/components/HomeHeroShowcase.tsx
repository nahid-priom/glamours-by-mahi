import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { mahiBanners, HOME_SIDE_PROMOS } from '../lib/mahi-assets'
import { preloadLcpImage } from '../lib/preload-lcp-image'
import { useActiveHeroSlides } from '@/features/website-settings/hooks/useHeroSlides'
import { usePublicHeroSideSettings } from '@/features/website-settings/hooks/useHeroSideSettings'
import type { HeroSidePromo } from '@/features/website-settings/types/hero-side.types'
import {
  HeroSlideVisual,
  mapPublicHeroSlideToView,
  type HeroSlideViewModel,
} from './HeroSlideVisual'

const AUTOPLAY_MS = 6500

const LUXURY_FALLBACK: HeroSlideViewModel = {
  id: 'luxury-1',
  src: mahiBanners.heroSlideLuxury,
  mobileSrc: mahiBanners.heroMobile,
  tabletSrc: null,
  alt: 'Glamorous Gallery by Mahi luxury beauty collection',
  position: 'center center',
  eyebrow: 'Glamorous Gallery By',
  heading: 'MAHI',
  highlight: 'Luxury Beauty Collection',
  description: 'Premium Beauty, Skincare & Wellness Products for Your Everyday Elegance',
  buttonLabel: 'Shop Now',
  buttonHref: '/shop',
  imageHref: null,
  eyebrowColor: '#FFFFFF',
  headingColor: '#FFFFFF',
  highlightColor: '#F3D77C',
  descriptionColor: '#FFFFFF',
  buttonBgColor: '#D4AF37',
  buttonTextColor: '#2D070F',
}

function HotSellingCopy({
  title,
  ctaLabel,
  href,
  titleColor,
  buttonBgColor,
  buttonTextColor,
  compact = false,
}: {
  title: string
  ctaLabel: string
  href: string
  titleColor: string
  buttonBgColor: string
  buttonTextColor: string
  compact?: boolean
}) {
  return (
    <div
      className={cn(
        'relative z-10 flex h-full w-full flex-col items-center justify-center text-center',
        compact ? 'px-3 py-3' : 'px-5 py-6 sm:px-8',
      )}
    >
      <h2
        className={cn(
          'font-serif font-bold uppercase tracking-[0.06em] drop-shadow-[0_2px_8px_rgba(0,0,0,0.55)] whitespace-nowrap',
          compact ? 'text-[12px] leading-none sm:text-base lg:text-lg' : 'text-2xl sm:text-3xl lg:text-4xl',
        )}
        style={{ color: titleColor }}
      >
        {title}
      </h2>
      {ctaLabel.trim() ? (
        <Link
          to={href}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full font-bold shadow-md transition hover:scale-[1.03] hover:brightness-105',
            compact
              ? 'mt-1.5 px-3 py-1 text-[11px] sm:mt-2 sm:px-4 sm:py-1.5 sm:text-[13px]'
              : 'mt-4 px-6 py-2.5 text-[15px] sm:mt-5 sm:px-7 sm:text-base',
          )}
          style={{
            background: `linear-gradient(135deg, ${buttonBgColor}cc 0%, ${buttonBgColor} 48%, ${buttonBgColor}dd 100%)`,
            color: buttonTextColor,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {ctaLabel} <ArrowRight className={cn(compact ? 'h-3.5 w-3.5' : 'h-4 w-4')} aria-hidden />
        </Link>
      ) : null}
    </div>
  )
}

function NewArrivalsCopy({
  title,
  subtitle,
  ctaLabel,
  href,
  titleColor,
  subtitleColor,
  buttonBgColor,
  buttonTextColor,
  buttonBorderColor,
  compact = false,
}: {
  title: string
  subtitle: string
  ctaLabel: string
  href: string
  titleColor: string
  subtitleColor: string
  buttonBgColor: string
  buttonTextColor: string
  buttonBorderColor: string
  compact?: boolean
}) {
  return (
    <div
      className={cn(
        'relative z-10 flex h-full w-full flex-col items-center justify-center text-center',
        compact ? 'px-3 py-3' : 'px-5 py-6 sm:px-8',
      )}
    >
      <h2
        className={cn(
          'font-serif font-bold uppercase tracking-[0.08em] drop-shadow-[0_2px_8px_rgba(0,0,0,0.55)] whitespace-nowrap',
          compact ? 'text-[12px] leading-none sm:text-base lg:text-lg' : 'text-2xl sm:text-3xl lg:text-4xl',
        )}
        style={{ color: titleColor }}
      >
        {title}
      </h2>
      {subtitle.trim() ? (
        <div className={cn('hidden items-center gap-2 sm:flex', compact ? 'mt-1' : 'mt-2')}>
          <span className="h-px w-5 opacity-70" style={{ backgroundColor: buttonBorderColor }} aria-hidden />
          <span className="text-[11px] sm:text-xs" style={{ color: subtitleColor, opacity: 0.85 }}>
            {subtitle}
          </span>
          <span className="h-px w-5 opacity-70" style={{ backgroundColor: buttonBorderColor }} aria-hidden />
        </div>
      ) : null}
      {ctaLabel.trim() ? (
        <Link
          to={href}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border font-bold transition hover:scale-[1.03]',
            compact
              ? 'mt-1.5 px-3 py-1 text-[11px] sm:mt-2 sm:px-4 sm:py-1.5 sm:text-[13px]'
              : 'mt-4 px-6 py-2.5 text-[15px] sm:mt-5 sm:px-7 sm:text-base',
          )}
          style={{
            borderColor: buttonBorderColor,
            backgroundColor: `${buttonBgColor}d9`,
            color: buttonTextColor,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {ctaLabel} <ArrowRight className={cn(compact ? 'h-3.5 w-3.5' : 'h-4 w-4')} aria-hidden />
        </Link>
      ) : null}
    </div>
  )
}

function MainHeroCarousel() {
  const { data, isPending, isFetching } = useActiveHeroSlides()
  const dbSlides = useMemo(
    () => (data ?? []).filter((slide) => Boolean(slide.desktop_image_url)).map(mapPublicHeroSlideToView),
    [data],
  )
  // Never block LCP on a skeleton: paint a real image frame immediately.
  // Prefer live DB slides; until they arrive, use the branded fallback once
  // (not three copies) so we do not compete for bandwidth.
  const slides = useMemo(
    () => (dbSlides.length > 0 ? dbSlides : [LUXURY_FALLBACK]),
    [dbSlides],
  )
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  const count = slides.length
  const awaitingRemote = isPending && dbSlides.length === 0
  const lcpHref = useMemo(() => {
    const first = slides[0]
    if (!first) return null
    if (typeof window === 'undefined') return first.src
    const isNarrow = window.matchMedia('(max-width: 639px)').matches
    return isNarrow && first.mobileSrc ? first.mobileSrc : first.src
  }, [slides])

  useEffect(() => {
    if (active >= count && count > 0) setActive(0)
  }, [active, count])

  useEffect(() => {
    preloadLcpImage(lcpHref)
  }, [lcpHref])

  useEffect(() => {
    if (count <= 1 || paused) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // Hold autoplay until remote slides settle so LCP is not mid-slide.
    if (awaitingRemote || (isFetching && dbSlides.length === 0)) return
    const id = window.setInterval(() => {
      if (document.hidden) return
      setActive((prev) => (prev + 1) % count)
    }, AUTOPLAY_MS)
    return () => window.clearInterval(id)
  }, [count, paused, awaitingRemote, isFetching, dbSlides.length])

  return (
    <div
      className="relative h-full overflow-hidden rounded-2xl bg-[#4A0E1A] shadow-sm ring-1 ring-black/5"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-roledescription="carousel"
      aria-label="Homepage hero"
      aria-busy={awaitingRemote || undefined}
    >
      <div
        className="flex h-full w-full transition-transform duration-500 ease-out"
        style={{ transform: `translateX(${-active * 100}%)` }}
      >
        {slides.map((slide, index) => {
          const nearActive =
            index === active ||
            index === (active + 1) % count ||
            index === (active - 1 + count) % count
          return (
            <div key={slide.id} className="relative h-full w-full shrink-0">
              {nearActive ? (
                <HeroSlideVisual
                  slide={slide}
                  priority={index === active}
                  className="relative h-full w-full"
                />
              ) : (
                <div className="h-full w-full bg-[#4A0E1A]" aria-hidden />
              )}
            </div>
          )
        })}
      </div>

      {count > 1 ? (
        <div className="absolute bottom-3 left-4 z-20 flex gap-1.5 sm:bottom-4 sm:left-5">
          {slides.map((slide, index) => (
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
      ) : null}
    </div>
  )
}

function mergeSidePromo(
  saved: HeroSidePromo | undefined,
  fallback: (typeof HOME_SIDE_PROMOS)[number],
) {
  return {
    id: saved?.id ?? fallback.id,
    title: saved?.title?.trim() || fallback.title,
    subtitle: saved?.subtitle?.trim() || '',
    ctaLabel: saved?.ctaLabel?.trim() || ('cta' in fallback ? fallback.cta : '') || '',
    to: saved?.linkUrl?.trim() || fallback.to,
    image: saved?.imageUrl || fallback.image,
    mobileImage: saved?.mobileImageUrl || saved?.imageUrl || fallback.mobileImage,
    variant: saved?.variant || fallback.variant,
    titleColor: saved?.titleColor || '#FFFFFF',
    subtitleColor: saved?.subtitleColor || '#FFFFFF',
    buttonBgColor: saved?.buttonBgColor || '#D4AF37',
    buttonTextColor: saved?.buttonTextColor || '#2D070F',
    buttonBorderColor: saved?.buttonBorderColor || '#D4AF37',
  }
}

function SidePromoCard({
  promo,
}: {
  promo: ReturnType<typeof mergeSidePromo>
}) {
  if (promo.variant === 'overlay-hot' || promo.variant === 'overlay-new') {
    return (
      <Link
        to={promo.to}
        className="group relative block min-h-[110px] flex-1 overflow-hidden rounded-xl bg-[#4A0E1A] shadow-sm ring-1 ring-black/5 transition duration-300 hover:shadow-md sm:rounded-2xl lg:min-h-0"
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
          {promo.variant === 'overlay-hot' ? (
            <HotSellingCopy
              compact
              title={promo.title}
              ctaLabel={promo.ctaLabel || 'See Now'}
              href={promo.to}
              titleColor={promo.titleColor}
              buttonBgColor={promo.buttonBgColor}
              buttonTextColor={promo.buttonTextColor}
            />
          ) : (
            <NewArrivalsCopy
              compact
              title={promo.title}
              subtitle={promo.subtitle || 'Fresh picks'}
              ctaLabel={promo.ctaLabel || 'See Now'}
              href={promo.to}
              titleColor={promo.titleColor}
              subtitleColor={promo.subtitleColor}
              buttonBgColor={promo.buttonBgColor}
              buttonTextColor={promo.buttonTextColor}
              buttonBorderColor={promo.buttonBorderColor}
            />
          )}
        </div>
      </Link>
    )
  }

  return (
    <Link
      to={promo.to}
      className="group relative block min-h-[110px] flex-1 overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-black/5 transition duration-300 hover:shadow-md sm:rounded-2xl lg:min-h-0"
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
  const { data: sideSettings } = usePublicHeroSideSettings()
  const sidePromos = useMemo(() => {
    const saved = sideSettings?.promos ?? []
    return HOME_SIDE_PROMOS.map((fallback, index) => mergeSidePromo(saved[index], fallback))
  }, [sideSettings])

  return (
    <section className="bg-white pt-3 sm:pt-6 lg:pt-10" aria-label="Featured promotions">
      <div className="sf-container max-w-[1440px]">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.75fr)_minmax(280px,0.9fr)] lg:gap-4 lg:items-stretch">
          <div className="aspect-[16/9] min-h-[180px] sm:aspect-[16/6] sm:min-h-[260px] lg:aspect-auto lg:h-[380px] xl:h-[420px]">
            <MainHeroCarousel />
          </div>
          <div className="flex flex-col gap-3 sm:h-[160px] sm:flex-row lg:h-[380px] lg:flex-col xl:h-[420px]">
            {sidePromos.map((promo) => (
              <SidePromoCard key={promo.id} promo={promo} />
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

/** Used by POS preview — same side cards as the live homepage. */
export function HomeHeroSidePromosPreview() {
  const { data: sideSettings } = usePublicHeroSideSettings()
  const sidePromos = useMemo(() => {
    const saved = sideSettings?.promos ?? []
    return HOME_SIDE_PROMOS.map((fallback, index) => mergeSidePromo(saved[index], fallback))
  }, [sideSettings])

  return (
    <div className="flex flex-col gap-3 sm:h-[160px] sm:flex-row lg:h-[380px] lg:flex-col xl:h-[420px]">
      {sidePromos.map((promo) => (
        <SidePromoCard key={promo.id} promo={promo} />
      ))}
    </div>
  )
}
