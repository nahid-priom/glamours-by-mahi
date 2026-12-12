import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { resolveWebsiteMediaUrl } from '@/features/website-settings/repositories/hero.repository'

export function BeautyGuideDetailPage() {
  const { guideId } = useParams<{ guideId: string }>()
  const { data: homepageSettings, isLoading } = useQuery({
    queryKey: ['storefront', 'public-homepage'],
    queryFn: async () => {
      const { homepageService } = await import(
        '@/features/website-settings/services/homepage.service'
      )
      return homepageService.fetchPublic()
    },
    staleTime: 30 * 1000,
  })

  const guide = (homepageSettings?.beautyGuides ?? []).find((g) => g.id === guideId)
  const imageSrc = resolveWebsiteMediaUrl(guide?.imagePath)

  if (isLoading) {
    return (
      <div className="sf-container max-w-3xl py-16 text-sm text-[#71616A]">Loading guide…</div>
    )
  }

  if (!guide) {
    return (
      <div className="sf-container max-w-3xl space-y-4 py-16">
        <p className="text-[#71616A]">Guide not found.</p>
        <Link to="/" className="inline-flex items-center gap-1 text-sm font-semibold text-[#FF477E]">
          <ArrowLeft className="h-4 w-4" /> Back home
        </Link>
      </div>
    )
  }

  const dateLabel = (() => {
    const d = new Date(guide.publishedAt)
    if (Number.isNaN(d.getTime())) return guide.publishedAt
    return d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
  })()

  return (
    <article className="bg-white pb-16">
      <div className="sf-container max-w-3xl py-6 sm:py-10">
        <Link
          to="/beauty-guides"
          className="inline-flex items-center gap-1 text-sm font-semibold text-[#C45B8A] hover:text-[#FF477E]"
        >
          <ArrowLeft className="h-4 w-4" />
          All Beauty Guides
        </Link>

        <p className="mt-6 text-xs font-semibold uppercase tracking-[0.2em] text-[#71616A]">
          {dateLabel}
        </p>
        <h1 className="mt-2 font-serif text-3xl leading-tight text-[#2A1C16] sm:text-4xl">
          {guide.headline}
        </h1>

        {imageSrc ? (
          <div className="mt-6 overflow-hidden rounded-2xl">
            <img
              src={imageSrc}
              alt={guide.headline}
              className="aspect-[16/9] w-full object-cover"
            />
          </div>
        ) : null}

        <div className="mt-8 whitespace-pre-wrap text-[15px] leading-7 text-[#3A2E34]">
          {guide.details?.trim() || 'No details added yet.'}
        </div>
      </div>
    </article>
  )
}

export function BeautyGuidesIndexPage() {
  const { data: homepageSettings, isLoading } = useQuery({
    queryKey: ['storefront', 'public-homepage'],
    queryFn: async () => {
      const { homepageService } = await import(
        '@/features/website-settings/services/homepage.service'
      )
      return homepageService.fetchPublic()
    },
    staleTime: 30 * 1000,
  })

  const guides = (homepageSettings?.beautyGuides ?? []).filter(
    (g) => g.headline?.trim() && g.imagePath,
  )

  return (
    <div className="bg-white pb-16">
      <div className="sf-container max-w-[1100px] py-8 sm:py-12">
        <h1 className="font-serif text-3xl sm:text-4xl">
          <span className="text-[#C45B8A]">Beauty</span>{' '}
          <span className="text-[#2A1C16]">Guides</span>
        </h1>
        <p className="mt-2 text-sm text-[#71616A]">Tips, buying guides, and skincare know-how.</p>

        {isLoading ? (
          <p className="mt-10 text-sm text-[#71616A]">Loading…</p>
        ) : guides.length === 0 ? (
          <p className="mt-10 text-sm text-[#71616A]">No guides published yet.</p>
        ) : (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {guides.map((guide) => {
              const src = resolveWebsiteMediaUrl(guide.imagePath)
              return (
                <Link
                  key={guide.id}
                  to={`/beauty-guides/${guide.id}`}
                  className="group overflow-hidden rounded-2xl border border-[#F0E6EA] transition hover:shadow-md"
                >
                  {src ? (
                    <img
                      src={src}
                      alt={guide.headline}
                      className="aspect-[4/3] w-full object-cover transition duration-500 group-hover:scale-[1.02]"
                    />
                  ) : null}
                  <div className="p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#71616A]">
                      {guide.publishedAt}
                    </p>
                    <h2 className="mt-1 line-clamp-2 font-semibold text-[#2A1C16] group-hover:text-[#C45B8A]">
                      {guide.headline}
                    </h2>
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
