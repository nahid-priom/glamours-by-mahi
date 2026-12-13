import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import { resolveWebsiteMediaUrl } from '@/features/website-settings/repositories/hero.repository'

function formatGuideDate(value: string): { day: string; month: string } {
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) {
    return { day: '--', month: '---' }
  }
  return {
    day: String(d.getDate()).padStart(2, '0'),
    month: d.toLocaleString('en-US', { month: 'short' }).toUpperCase(),
  }
}

export function HomeBeautyGuide() {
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

  if (homepageSettings?.beautyGuideEnabled !== true) return null

  const guides = (homepageSettings.beautyGuides ?? []).filter(
    (g) => g.headline?.trim() && g.imagePath,
  )
  if (guides.length === 0) return null

  return (
    <section className="bg-white py-8 sm:py-10 lg:py-12">
      <div className="sf-container max-w-[1440px]">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif text-2xl sm:text-3xl">
            <span className="text-[#C45B8A]">Beauty</span>{' '}
            <span className="text-[#2A1C16]">Guide</span>
          </h2>
          <Link
            to="/beauty-guides"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#FF477E] bg-white px-4 py-2 text-sm font-semibold text-[#FF477E] shadow-sm transition hover:bg-[#FFF0F5] hover:text-[#A6094D]"
          >
            View All <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>

        <div className="-mx-1 flex gap-4 overflow-x-auto px-1 pb-1 scrollbar-hide sm:gap-5 lg:grid lg:grid-cols-4 lg:overflow-visible">
          {guides.map((guide) => {
            const src = resolveWebsiteMediaUrl(guide.imagePath)
            if (!src) return null
            const { day, month } = formatGuideDate(guide.publishedAt)
            return (
              <Link
                key={guide.id}
                to={`/beauty-guides/${guide.id}`}
                className="group w-[72%] max-w-[280px] shrink-0 sm:w-auto sm:max-w-none"
              >
                <div className="relative overflow-hidden rounded-2xl">
                  <img
                    src={src}
                    alt={guide.headline}
                    className="aspect-[4/3] w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                    loading="lazy"
                    decoding="async"
                  />
                  <div className="absolute left-3 top-3 grid h-12 w-12 place-content-center rounded-xl bg-white/95 text-center shadow-sm">
                    <span className="text-sm font-bold leading-none text-[#2A1C16]">{day}</span>
                    <span className="mt-0.5 text-[9px] font-semibold uppercase tracking-wide text-[#71616A]">
                      {month}
                    </span>
                  </div>
                </div>
                <h3 className="mt-3 line-clamp-2 text-sm font-semibold leading-snug text-[#2A1C16] transition group-hover:text-[#C45B8A] sm:text-[15px]">
                  {guide.headline}
                </h3>
              </Link>
            )
          })}
        </div>
      </div>
    </section>
  )
}
