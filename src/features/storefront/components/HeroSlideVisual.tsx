import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { mahiDecor } from '../lib/mahi-assets'
import { resolveCtaHref } from '@/features/website-settings/services/hero-link-builder.service'
import { heroService } from '@/features/website-settings/services/hero.service'
import type { HeroSlideRow, PublicHeroSlide } from '@/features/website-settings/types/hero.types'

export type HeroSlideViewModel = {
  id: string
  src: string
  /** Optional responsive sources — browser picks one via <picture>, never both downloads. */
  mobileSrc?: string | null
  tabletSrc?: string | null
  alt: string
  position: string
  eyebrow: string
  heading: string
  highlight: string
  description: string
  buttonLabel: string
  buttonHref: string
  imageHref: string | null
  eyebrowColor: string
  headingColor: string
  highlightColor: string
  descriptionColor: string
  buttonBgColor: string
  buttonTextColor: string
}

const DEFAULT_COLORS = {
  eyebrowColor: '#FFFFFF',
  headingColor: '#FFFFFF',
  highlightColor: '#F3D77C',
  descriptionColor: '#FFFFFF',
  buttonBgColor: '#D4AF37',
  buttonTextColor: '#2D070F',
} as const

function isExternalUrl(url: string): boolean {
  return url.startsWith('http://') || url.startsWith('https://')
}

export function heroSlideObjectPosition(slide: {
  image_object_position: string
  image_focal_x: number | null
  image_focal_y: number | null
}): string {
  if (
    slide.image_object_position === 'custom' &&
    slide.image_focal_x != null &&
    slide.image_focal_y != null
  ) {
    return `${slide.image_focal_x}% ${slide.image_focal_y}%`
  }
  return slide.image_object_position || 'center'
}

function colorsFrom(slide: {
  text_color?: string | null
  highlight_color?: string | null
  button_bg_color?: string | null
  button_text_color?: string | null
  eyebrow_color?: string | null
  heading_color?: string | null
  description_color?: string | null
}) {
  const legacy = slide.text_color?.trim() || DEFAULT_COLORS.headingColor
  return {
    eyebrowColor: slide.eyebrow_color?.trim() || legacy,
    headingColor: slide.heading_color?.trim() || legacy,
    highlightColor: slide.highlight_color?.trim() || DEFAULT_COLORS.highlightColor,
    descriptionColor: slide.description_color?.trim() || legacy,
    buttonBgColor: slide.button_bg_color?.trim() || DEFAULT_COLORS.buttonBgColor,
    buttonTextColor: slide.button_text_color?.trim() || DEFAULT_COLORS.buttonTextColor,
  }
}

export function mapPublicHeroSlideToView(slide: PublicHeroSlide): HeroSlideViewModel {
  const buttonHref =
    resolveCtaHref(slide.primary_cta_type, slide.primary_cta_config, slide.primary_cta_url) ||
    '/shop'
  const imageHref = slide.secondary_cta_enabled
    ? resolveCtaHref(
        slide.secondary_cta_type,
        slide.secondary_cta_config,
        slide.secondary_cta_url,
      ) || null
    : null

  return {
    id: slide.id,
    src: slide.desktop_image_url || '',
    mobileSrc: slide.mobile_image_url || null,
    tabletSrc: slide.tablet_image_url || null,
    alt: slide.image_alt || slide.heading || 'Promotional banner',
    position: heroSlideObjectPosition(slide),
    eyebrow: slide.eyebrow ?? '',
    heading: slide.heading ?? '',
    highlight: slide.highlight_text ?? '',
    description: slide.description ?? '',
    buttonLabel: slide.primary_cta_label || 'Shop Now',
    buttonHref,
    imageHref,
    ...colorsFrom(slide),
  }
}

export function mapHeroSlideRowToView(slide: HeroSlideRow): HeroSlideViewModel {
  const buttonHref =
    resolveCtaHref(slide.primary_cta_type, slide.primary_cta_config, slide.primary_cta_url) ||
    '/shop'
  const imageHref = slide.secondary_cta_enabled
    ? resolveCtaHref(
        slide.secondary_cta_type,
        slide.secondary_cta_config,
        slide.secondary_cta_url,
      ) || null
    : null

  return {
    id: slide.id,
    src: heroService.mediaUrl(slide.desktop_image_path) || '',
    mobileSrc: slide.mobile_image_path
      ? heroService.mediaUrl(slide.mobile_image_path)
      : null,
    tabletSrc: slide.tablet_image_path
      ? heroService.mediaUrl(slide.tablet_image_path)
      : null,
    alt: slide.image_alt || slide.heading || 'Promotional banner',
    position: heroSlideObjectPosition(slide),
    eyebrow: slide.eyebrow ?? '',
    heading: slide.heading ?? '',
    highlight: slide.highlight_text ?? '',
    description: slide.description ?? '',
    buttonLabel: slide.primary_cta_label || 'Shop Now',
    buttonHref,
    imageHref,
    ...colorsFrom(slide),
  }
}

export function HeroBrandOverlay({
  eyebrow,
  heading,
  highlight,
  description,
  buttonLabel,
  buttonHref,
  eyebrowColor = DEFAULT_COLORS.eyebrowColor,
  headingColor = DEFAULT_COLORS.headingColor,
  highlightColor = DEFAULT_COLORS.highlightColor,
  descriptionColor = DEFAULT_COLORS.descriptionColor,
  buttonBgColor = DEFAULT_COLORS.buttonBgColor,
  buttonTextColor = DEFAULT_COLORS.buttonTextColor,
  interactive = true,
}: {
  eyebrow: string
  heading: string
  highlight: string
  description: string
  buttonLabel: string
  buttonHref: string
  eyebrowColor?: string
  headingColor?: string
  highlightColor?: string
  descriptionColor?: string
  buttonBgColor?: string
  buttonTextColor?: string
  interactive?: boolean
}) {
  const buttonClass =
    'mt-2 inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[11px] font-bold shadow-[0_8px_22px_-8px_rgba(0,0,0,0.35)] transition hover:scale-[1.03] hover:brightness-105 sm:mt-4 sm:gap-2 sm:px-7 sm:py-2.5 sm:text-[15px]'
  const buttonStyle = {
    background: `linear-gradient(135deg, ${buttonBgColor}cc 0%, ${buttonBgColor} 48%, ${buttonBgColor}dd 100%)`,
    color: buttonTextColor,
  } as const

  const cta = buttonLabel.trim() ? (
    interactive ? (
      isExternalUrl(buttonHref) ? (
        <a
          href={buttonHref}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClass}
          style={buttonStyle}
          onClick={(e) => e.stopPropagation()}
        >
          {buttonLabel} <ArrowRight className="h-3 w-3 sm:h-4 sm:w-4" aria-hidden />
        </a>
      ) : (
        <Link
          to={buttonHref || '/shop'}
          className={buttonClass}
          style={buttonStyle}
          onClick={(e) => e.stopPropagation()}
        >
          {buttonLabel} <ArrowRight className="h-3 w-3 sm:h-4 sm:w-4" aria-hidden />
        </Link>
      )
    ) : (
      <span className={buttonClass} style={buttonStyle}>
        {buttonLabel} <ArrowRight className="h-3 w-3 sm:h-4 sm:w-4" aria-hidden />
      </span>
    )
  ) : null

  return (
    <div className="relative z-10 flex h-full w-full flex-col items-center justify-center px-3 py-3 text-center sm:px-6 sm:py-5 lg:px-8">
      {eyebrow.trim() ? (
        <p
          className="text-[7px] font-semibold uppercase tracking-[0.18em] drop-shadow-[0_2px_6px_rgba(0,0,0,0.55)] sm:text-[11px] sm:tracking-[0.26em]"
          style={{ color: eyebrowColor }}
        >
          {eyebrow}
        </p>
      ) : null}
      {heading.trim() ? (
        <h1
          className="mt-0.5 font-serif text-[1.35rem] font-bold tracking-[0.16em] drop-shadow-[0_2px_10px_rgba(0,0,0,0.55)] sm:mt-1 sm:text-4xl sm:tracking-[0.2em] lg:text-[3.1rem]"
          style={{ color: headingColor }}
        >
          {heading}
        </h1>
      ) : null}
      {highlight.trim() ? (
        <p
          className="mt-0.5 font-serif text-[11px] italic drop-shadow-[0_2px_8px_rgba(0,0,0,0.5)] sm:mt-1 sm:text-lg lg:text-xl"
          style={{ color: highlightColor }}
        >
          {highlight}
        </p>
      ) : null}
      <img
        src={mahiDecor.goldDivider}
        alt=""
        className="mt-1.5 hidden h-2 w-20 object-contain opacity-90 sm:mt-2.5 sm:block sm:h-2.5 sm:w-28"
        aria-hidden
      />
      {description.trim() ? (
        <p
          className="mt-1.5 hidden max-w-[230px] text-[11px] leading-relaxed drop-shadow-[0_2px_6px_rgba(0,0,0,0.5)] sm:mt-2 sm:block sm:max-w-[260px] sm:text-[12px]"
          style={{ color: descriptionColor, opacity: 0.9 }}
        >
          {description}
        </p>
      ) : null}
      {cta}
    </div>
  )
}

/** Single hero slide frame — same look as the storefront main carousel panel. */
export function HeroSlideVisual({
  slide,
  priority = false,
  interactive = true,
  className,
}: {
  slide: HeroSlideViewModel
  priority?: boolean
  interactive?: boolean
  className?: string
}) {
  const media = slide.src ? (
    <picture className="absolute inset-0 block h-full w-full">
      {slide.mobileSrc ? (
        <source media="(max-width: 639px)" srcSet={slide.mobileSrc} />
      ) : null}
      {slide.tabletSrc ? (
        <source media="(max-width: 1023px)" srcSet={slide.tabletSrc} />
      ) : null}
      <img
        src={slide.src}
        alt={slide.alt}
        className="h-full w-full object-cover"
        style={{ objectPosition: slide.position }}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
        decoding={priority ? 'sync' : 'async'}
        draggable={false}
        width={1440}
        height={640}
      />
    </picture>
  ) : (
    <div className="absolute inset-0 flex items-center justify-center bg-[#4A0E1A] text-sm text-white/70">
      Upload a cover image
    </div>
  )

  const linkedMedia =
    interactive && slide.imageHref ? (
      isExternalUrl(slide.imageHref) ? (
        <a
          href={slide.imageHref}
          target="_blank"
          rel="noopener noreferrer"
          className="absolute inset-0 block"
          aria-label={slide.alt}
        >
          {media}
        </a>
      ) : (
        <Link to={slide.imageHref} className="absolute inset-0 block" aria-label={slide.alt}>
          {media}
        </Link>
      )
    ) : (
      media
    )

  return (
    <div
      className={
        className ??
        'relative h-full w-full overflow-hidden rounded-2xl bg-[#4A0E1A] shadow-sm ring-1 ring-black/5'
      }
    >
      {linkedMedia}
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 flex w-[58%] max-w-[280px] sm:w-[42%] sm:max-w-none lg:w-[34%]">
        <div className={interactive ? 'pointer-events-auto h-full w-full' : 'h-full w-full'}>
          <HeroBrandOverlay
            eyebrow={slide.eyebrow}
            heading={slide.heading}
            highlight={slide.highlight}
            description={slide.description}
            buttonLabel={slide.buttonLabel}
            buttonHref={slide.buttonHref}
            eyebrowColor={slide.eyebrowColor}
            headingColor={slide.headingColor}
            highlightColor={slide.highlightColor}
            descriptionColor={slide.descriptionColor}
            buttonBgColor={slide.buttonBgColor}
            buttonTextColor={slide.buttonTextColor}
            interactive={interactive}
          />
        </div>
      </div>
    </div>
  )
}
