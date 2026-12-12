import { Link, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useHeroSlide } from '../hooks/useHeroSlides'
import { resolveCtaHref } from '../services/hero-link-builder.service'
import {
  HeroSlideVisual,
  mapHeroSlideRowToView,
} from '@/features/storefront/components/HeroSlideVisual'
import { HomeHeroSidePromosPreview } from '@/features/storefront/components/HomeHeroShowcase'

export function HeroSlidePreviewPage() {
  const { id } = useParams()
  const { data: slide, isLoading } = useHeroSlide(id)

  if (isLoading) {
    return (
      <div className="p-6">
        <Skeleton className="h-[420px] w-full rounded-2xl" />
      </div>
    )
  }

  if (!slide) {
    return (
      <div className="p-6 text-center text-sm text-[var(--sf-muted)]">Slide not found.</div>
    )
  }

  const view = mapHeroSlideRowToView(slide)
  const buttonHref =
    resolveCtaHref(slide.primary_cta_type, slide.primary_cta_config, slide.primary_cta_url) ||
    'None'
  const imageHref = slide.secondary_cta_enabled
    ? resolveCtaHref(
        slide.secondary_cta_type,
        slide.secondary_cta_config,
        slide.secondary_cta_url,
      ) || 'None'
    : 'Off'

  return (
    <div className="min-h-screen bg-white">
      <div className="border-b border-[var(--sf-border)] bg-[var(--sf-primary-soft)]/40 px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
          <div>
            <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
              <Link to={`/settings/website/hero/${slide.id}`}>
                <ArrowLeft className="h-4 w-4" /> Back to editor
              </Link>
            </Button>
            <h1 className="font-serif text-2xl text-[var(--sf-ink)]">
              Preview · {slide.internal_name}
            </h1>
            <p className="text-sm text-[var(--sf-muted)]">
              Status: {slide.status} · Button: {buttonHref} · Image click: {imageHref}
            </p>
          </div>
          <Button asChild variant="outline" className="rounded-full">
            <a href="/" target="_blank" rel="noreferrer">
              Open homepage
            </a>
          </Button>
        </div>
      </div>

      <section className="bg-white pt-3 sm:pt-6 lg:pt-10" aria-label="Homepage hero preview">
        <div className="sf-container max-w-[1440px]">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-[var(--sf-muted)]">
            As shown on the website
          </p>
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1.75fr)_minmax(280px,0.9fr)] lg:gap-4 lg:items-stretch">
            <div className="aspect-[16/9] min-h-[180px] sm:aspect-[16/6] sm:min-h-[260px] lg:aspect-auto lg:h-[380px] xl:h-[420px]">
              <HeroSlideVisual slide={view} priority interactive={false} />
            </div>
            <HomeHeroSidePromosPreview />
          </div>
        </div>
      </section>
    </div>
  )
}
