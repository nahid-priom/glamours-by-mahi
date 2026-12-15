import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Skeleton } from '@/components/ui/skeleton'
import { ProductCarousel } from './ProductCarousel'
import { storefrontService } from '../storefront.service'
import { useRecentlyViewed } from '../hooks/useRecentlyViewed'

function CarouselSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
      {Array.from({ length: 5 }).map((_, i) => (
        <Skeleton key={i} className="aspect-[3/4] rounded-2xl" />
      ))}
    </div>
  )
}

/** Below-the-fold carousels — only fetch after the block nears the viewport. */
export function RecommendedProducts() {
  const rootRef = useRef<HTMLDivElement>(null)
  const [enabled, setEnabled] = useState(false)
  const { ids } = useRecentlyViewed()

  useEffect(() => {
    const el = rootRef.current
    if (!el || enabled) return
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setEnabled(true)
          obs.disconnect()
        }
      },
      // Start fetching before the section is fully on screen.
      { rootMargin: '480px' },
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [enabled])

  const {
    data: recentlyViewed = [],
    isPending: recentPending,
  } = useQuery({
    queryKey: ['storefront', 'recently-viewed', ids],
    queryFn: () => storefrontService.getProductsByIds(ids, 8),
    enabled: enabled && ids.length > 0,
    staleTime: 60_000,
  })

  const {
    data: recentlyAdded = [],
    isPending: addedPending,
  } = useQuery({
    queryKey: ['storefront', 'recently-added'],
    queryFn: () => storefrontService.getRecentlyAdded(8),
    enabled,
    staleTime: 60_000,
  })

  const {
    data: recommended = [],
    isPending: recommendedPending,
  } = useQuery({
    queryKey: ['storefront', 'recommended'],
    queryFn: async () => {
      const featured = await storefrontService.getFeatured(4)
      const trending = await storefrontService.getTrending(4)
      const seen = new Set<string>()
      return [...featured, ...trending].filter((p) => {
        if (seen.has(p.id)) return false
        seen.add(p.id)
        return true
      })
    },
    enabled,
    staleTime: 60_000,
  })

  const showRecentSkeleton = enabled && ids.length > 0 && recentPending
  const showAddedSkeleton = enabled && addedPending
  const showRecommendedSkeleton = enabled && recommendedPending

  return (
    <div
      ref={rootRef}
      className="mt-16 min-h-[4rem] space-y-14 border-t border-[#22171C]/5 pt-14 sm:mt-20 sm:pt-16"
    >
      {!enabled ? null : (
        <>
          {(showRecentSkeleton || recentlyViewed.length > 0) && (
            showRecentSkeleton ? (
              <section>
                <p className="text-[11px] uppercase tracking-[0.3em] text-[#6B7280]">Your History</p>
                <h2 className="mt-2 font-serif text-3xl text-[#22171C] sm:text-4xl">Recently Viewed</h2>
                <div className="mt-8">
                  <CarouselSkeleton />
                </div>
              </section>
            ) : (
              <ProductCarousel
                subtitle="Your History"
                title="Recently Viewed"
                products={recentlyViewed}
                eagerImageCount={2}
              />
            )
          )}

          {(showAddedSkeleton || recentlyAdded.length > 0) && (
            showAddedSkeleton ? (
              <section>
                <p className="text-[11px] uppercase tracking-[0.3em] text-[#6B7280]">Just Dropped</p>
                <h2 className="mt-2 font-serif text-3xl text-[#22171C] sm:text-4xl">Recently Added</h2>
                <div className="mt-8">
                  <CarouselSkeleton />
                </div>
              </section>
            ) : (
              <ProductCarousel
                subtitle="Just Dropped"
                title="Recently Added"
                products={recentlyAdded}
                eagerImageCount={2}
              />
            )
          )}

          {(showRecommendedSkeleton || recommended.length > 0) && (
            showRecommendedSkeleton ? (
              <section>
                <p className="text-[11px] uppercase tracking-[0.3em] text-[#6B7280]">Curated For You</p>
                <h2 className="mt-2 font-serif text-3xl text-[#22171C] sm:text-4xl">Recommended For You</h2>
                <div className="mt-8">
                  <CarouselSkeleton />
                </div>
              </section>
            ) : (
              <ProductCarousel
                subtitle="Curated For You"
                title="Recommended For You"
                products={recommended}
                eagerImageCount={2}
              />
            )
          )}
        </>
      )}
    </div>
  )
}
