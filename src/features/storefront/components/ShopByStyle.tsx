import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import { LazyImage } from './LazyImage'
import { resolveWebsiteMediaUrl } from '@/features/website-settings/repositories/hero.repository'

export function ShopByStyle() {
  const { data: homepageSettings } = useQuery({
    queryKey: ['storefront', 'public-homepage'],
    queryFn: async () => {
      const { homepageService } = await import(
        '@/features/website-settings/services/homepage.service'
      )
      return homepageService.fetchPublic()
    },
    staleTime: 30 * 1000,
  })

  if (homepageSettings?.shopByStyleEnabled !== true) return null

  const styles = (homepageSettings.shopByStyles ?? []).filter(
    (s) => s.name?.trim() && s.imagePath && (s.productIds?.length ?? 0) > 0,
  )
  if (styles.length === 0) return null

  return (
    <section className="bg-white py-8 sm:py-10 lg:py-12">
      <div className="sf-container max-w-[1440px]">
        <div className="mb-5 flex items-end justify-between gap-3 sm:mb-6">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[#B8956A]">
              Curated for you
            </p>
            <h2 className="mt-1 font-serif text-2xl text-[#2A1C16] sm:text-[1.75rem]">
              Shop by Style
            </h2>
          </div>
          <Link
            to="/shop"
            className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#8B6F4E] transition hover:text-[#4A0E1A]"
          >
            View all <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>

        <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-1 scrollbar-hide sm:gap-3.5 lg:grid lg:grid-cols-6 lg:overflow-visible">
          {styles.map((style) => {
            const imageSrc = resolveWebsiteMediaUrl(style.imagePath)
            if (!imageSrc) return null
            return (
              <Link
                key={style.id}
                to={`/shop?styleId=${encodeURIComponent(style.id)}`}
                className="group relative aspect-[3/4] w-[42%] max-w-[180px] shrink-0 overflow-hidden rounded-2xl sm:w-auto sm:max-w-none"
              >
                <LazyImage
                  src={imageSrc}
                  alt={style.name}
                  aspectRatio="portrait"
                  className="h-full transition duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-transparent transition group-hover:from-black/65" />
                <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3 sm:p-3.5">
                  <p className="font-serif text-base text-white sm:text-lg">{style.name}</p>
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#E8D5B5] text-[#2A1C16] transition group-hover:bg-[#F3E4C8] sm:h-8 sm:w-8">
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </span>
                </div>
              </Link>
            )
          })}
        </div>
      </div>
    </section>
  )
}
