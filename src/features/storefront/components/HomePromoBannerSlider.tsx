import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { mahiBanners } from '../lib/mahi-assets'
import { resolveWebsiteMediaUrl } from '@/features/website-settings/repositories/hero.repository'
import type { PromoBannerItem } from '@/features/website-settings/types/homepage.types'

function SlideFrame({
  banner,
  fallback,
}: {
  banner: PromoBannerItem
  fallback: boolean
}) {
  const desktopSrc =
    resolveWebsiteMediaUrl(banner.desktopPath) ||
    (fallback ? mahiBanners.showroomDesktop : null)
  const mobileSrc =
    resolveWebsiteMediaUrl(banner.mobilePath) ||
    resolveWebsiteMediaUrl(banner.desktopPath) ||
    (fallback ? mahiBanners.freeShippingMobile : null)

  if (!desktopSrc && !mobileSrc) return null

  const alt = banner.alt?.trim() || 'Promotional banner'
  const to = banner.linkUrl?.trim() || '/shop'
  const external = /^https?:\/\//i.test(to)

  const frame = (
    <div className="overflow-hidden rounded-2xl shadow-sm ring-1 ring-[#FFC6D8]/70 transition duration-300 group-hover:shadow-md">
      {desktopSrc ? (
        <img
          src={desktopSrc}
          alt={alt}
          className="hidden w-full object-cover transition duration-700 group-hover:scale-[1.01] sm:block"
          loading="lazy"
          decoding="async"
        />
      ) : null}
      {mobileSrc ? (
        <img
          src={mobileSrc}
          alt={alt}
          className="block w-full object-cover sm:hidden"
          loading="lazy"
          decoding="async"
        />
      ) : null}
    </div>
  )

  if (external) {
    return (
      <a
        href={to}
        target="_blank"
        rel="noopener noreferrer"
        className="group block"
        aria-label={alt}
      >
        {frame}
      </a>
    )
  }

  return (
    <Link to={to} className="group block" aria-label={alt}>
      {frame}
    </Link>
  )
}

export function HomePromoBannerSlider({ banners }: { banners: PromoBannerItem[] }) {
  const slides = useMemo(
    () => banners.filter((b) => Boolean(b.desktopPath || b.mobilePath)),
    [banners],
  )

  const useFallback = slides.length === 0
  const items: PromoBannerItem[] = useFallback
    ? [
        {
          id: 'fallback',
          desktopPath: null,
          mobilePath: null,
          linkUrl: '/shop',
          alt: 'Promotional banner',
        },
      ]
    : slides

  const [active, setActive] = useState(0)
  const multi = items.length > 1

  useEffect(() => {
    setActive(0)
  }, [items.length, items[0]?.id])

  useEffect(() => {
    if (!multi) return
    const id = window.setInterval(() => {
      setActive((prev) => (prev + 1) % items.length)
    }, 5000)
    return () => window.clearInterval(id)
  }, [multi, items.length])

  const safeIndex = Math.min(active, items.length - 1)

  return (
    <div className="sf-container max-w-[1440px] py-4">
      <div className="relative overflow-hidden rounded-2xl">
        <div
          className="flex transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ transform: `translateX(-${safeIndex * 100}%)` }}
        >
          {items.map((banner) => (
            <div key={banner.id} className="w-full shrink-0 grow-0 basis-full">
              <SlideFrame banner={banner} fallback={useFallback} />
            </div>
          ))}
        </div>

        {multi ? (
          <div
            className="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex items-center justify-center gap-2.5 sm:bottom-4"
            role="tablist"
            aria-label="Promo banners"
          >
            {items.map((banner, index) => (
              <button
                key={banner.id}
                type="button"
                role="tab"
                aria-selected={index === safeIndex}
                aria-label={`Banner ${index + 1}`}
                onClick={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  setActive(index)
                }}
                className={cn(
                  'pointer-events-auto h-3 w-3 rounded-full border-2 border-[#D4AF37] shadow-sm transition sm:h-3.5 sm:w-3.5',
                  index === safeIndex
                    ? 'scale-110 bg-[#FF477E]'
                    : 'bg-[#FF477E]/45 hover:bg-[#FF477E]/75',
                )}
              />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}
