import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ProductCarousel } from './ProductCarousel'
import { storefrontService } from '../storefront.service'
import { useRecentlyViewed } from '../hooks/useRecentlyViewed'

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
      { rootMargin: '280px' },
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [enabled])

  const { data: recentlyViewed = [] } = useQuery({
    queryKey: ['storefront', 'recently-viewed', ids],
    queryFn: () => storefrontService.getProductsByIds(ids, 8),
    enabled: enabled && ids.length > 0,
    staleTime: 60_000,
  })

  const { data: recentlyAdded = [] } = useQuery({
    queryKey: ['storefront', 'recently-added'],
    queryFn: () => storefrontService.getRecentlyAdded(8),
    enabled,
    staleTime: 60_000,
  })

  const { data: recommended = [] } = useQuery({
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

  return (
    <div
      ref={rootRef}
      className="mt-16 min-h-[4rem] space-y-14 border-t border-[#22171C]/5 pt-14 sm:mt-20 sm:pt-16"
    >
      {!enabled ? null : (
        <>
          {recentlyViewed.length > 0 && (
            <ProductCarousel
              subtitle="Your History"
              title="Recently Viewed"
              products={recentlyViewed}
            />
          )}

          {recentlyAdded.length > 0 && (
            <ProductCarousel
              subtitle="Just Dropped"
              title="Recently Added"
              products={recentlyAdded}
            />
          )}

          {recommended.length > 0 && (
            <ProductCarousel
              subtitle="Curated For You"
              title="Recommended For You"
              products={recommended}
            />
          )}
        </>
      )}
    </div>
  )
}
