import { useQuery } from '@tanstack/react-query'
import { storefrontService } from './storefront.service'
import { HomeHeroShowcase } from './components/HomeHeroShowcase'
import { HomeFlashSaleBar } from './components/HomeFlashSaleBar'
import { HomePromoBannerSlider } from './components/HomePromoBannerSlider'
import { HomeCustomSections } from './components/HomeCustomSections'
import { BenefitStrip } from './components/BenefitStrip'
import { HomeFilteredProductSection } from './components/HomeFilteredProductSection'
import { FeaturedItemsEdit } from './components/FeaturedItemsEdit'
import { HomeCategoriesStrip } from './components/HomeCategoriesStrip'
import { ShopByStyle } from './components/ShopByStyle'
import { HomeBeautyGuide } from './components/HomeBeautyGuide'
import { NewsletterSection } from './components/NewsletterSection'
import { NearViewport } from './components/NearViewport'
import { trimProductIds, trendingIdsFromSettings } from './lib/home-section-ids'
import { LIVE_PRODUCT_QUERY } from './lib/live-product-query'
import { Skeleton } from '@/components/ui/skeleton'

function SectionSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
      {Array.from({ length: 5 }).map((_, i) => (
        <Skeleton key={i} className="aspect-[3/4] rounded-2xl" />
      ))}
    </div>
  )
}

export function HomePage() {
  const { data: homepageSettings, isLoading: homepageSettingsLoading } = useQuery({
    queryKey: ['storefront', 'public-homepage'],
    queryFn: async () => {
      const { homepageService } = await import(
        '@/features/website-settings/services/homepage.service'
      )
      return homepageService.fetchPublic()
    },
    staleTime: 5 * 60_000,
  })
  const selectedBestSellerIds = trimProductIds(homepageSettings?.bestSellingProductIds)
  const selectedNewArrivalIds = trimProductIds(homepageSettings?.newArrivalsProductIds)
  const selectedTrendingIds = trendingIdsFromSettings(homepageSettings)
  const selectedFeaturedIds = trimProductIds(homepageSettings?.featuredProductIds)
  // Settings are required for manual pin IDs + section enable flags (no wrong defaults flash).
  // Prefetch/bootstrap usually hydrate this cache before HomePage mounts.
  const settingsReady = !homepageSettingsLoading

  // Use isPending (not isLoading): while enabled:false during settings load, v5 reports
  // isLoading=false but isPending=true — that was causing blank carousels with no skeleton.
  const {
    data: bestSellers,
    isPending: bestSellersPending,
    isError: bestSellersError,
    refetch: refetchBestSellers,
  } = useQuery({
    queryKey: ['storefront', 'best-sellers', selectedBestSellerIds],
    queryFn: () => storefrontService.getBestSellers(10, selectedBestSellerIds),
    enabled: settingsReady,
    ...LIVE_PRODUCT_QUERY,
  })
  const {
    data: newArrivals,
    isPending: newArrivalsPending,
    isError: newArrivalsError,
    refetch: refetchNewArrivals,
  } = useQuery({
    queryKey: ['storefront', 'new-arrivals', selectedNewArrivalIds],
    queryFn: () => storefrontService.getNewArrivals(10, selectedNewArrivalIds),
    enabled: settingsReady,
    ...LIVE_PRODUCT_QUERY,
  })
  const {
    data: trending,
    isPending: trendingPending,
    isError: trendingError,
    refetch: refetchTrending,
  } = useQuery({
    queryKey: ['storefront', 'trending', selectedTrendingIds],
    queryFn: () => storefrontService.getTrending(12, selectedTrendingIds),
    enabled: settingsReady,
    ...LIVE_PRODUCT_QUERY,
  })
  const { data: featured, isPending: featuredPending } = useQuery({
    queryKey: ['storefront', 'featured', selectedFeaturedIds],
    queryFn: () => storefrontService.getFeatured(4, selectedFeaturedIds),
    enabled: settingsReady,
    ...LIVE_PRODUCT_QUERY,
  })

  // Only fetch limited fallback after featured resolves empty — avoid competing with critical carousels.
  const needLimitedFallback =
    settingsReady &&
    !featuredPending &&
    (featured?.length ?? 0) === 0 &&
    homepageSettings?.featuredEnabled !== false

  const { data: limited, isPending: limitedPending } = useQuery({
    queryKey: ['storefront', 'limited'],
    queryFn: () => storefrontService.getLimited(6),
    enabled: needLimitedFallback,
    ...LIVE_PRODUCT_QUERY,
  })

  const featuredEdit = (featured ?? limited ?? trending ?? []).slice(0, 4)
  const featuredSectionPending =
    !settingsReady ||
    featuredPending ||
    (needLimitedFallback && limitedPending && !featured?.length && !trending?.length)

  const flashEndsAt = homepageSettings?.flashEndsAt
  const flashLive =
    homepageSettings?.flashEnabled === true &&
    !!flashEndsAt &&
    new Date(flashEndsAt).getTime() > Date.now()

  return (
    <div className="overflow-x-hidden bg-white">
      <HomeHeroShowcase />

      {flashLive && flashEndsAt ? (
        <HomeFlashSaleBar
          title={homepageSettings?.flashTitle || 'Mahi Flash'}
          subtitle={homepageSettings?.flashSubtitle || 'Ends in'}
          endsAt={flashEndsAt}
          linkUrl={homepageSettings?.flashLinkUrl || '/shop'}
        />
      ) : null}

      <HomeCategoriesStrip />

      {homepageSettings?.bestSellingEnabled !== false ? (
        <HomeFilteredProductSection
          className="bg-white py-8 sm:py-10 lg:py-12"
          title={homepageSettings?.bestSellingTitle || 'Best Selling Products'}
          subtitle={
            homepageSettings?.bestSellingDescription ||
            'Customer Favorites, Trusted by Thousands.'
          }
          to="/shop?collection=best-selling"
          linkLabel="View All"
          products={bestSellers ?? []}
          loading={!settingsReady || bestSellersPending}
          error={bestSellersError}
          onRetry={() => void refetchBestSellers()}
          skeleton={<SectionSkeleton />}
        />
      ) : null}

      {homepageSettings?.newArrivalsEnabled !== false ? (
        <HomeFilteredProductSection
          className="bg-[#FFF5F8] py-8 sm:py-10 lg:py-12"
          title={homepageSettings?.newArrivalsTitle || 'New Arrivals'}
          subtitle={
            homepageSettings?.newArrivalsDescription || 'Fresh drops you will love.'
          }
          to="/shop?collection=new-arrivals"
          linkLabel="View All"
          products={newArrivals ?? []}
          loading={!settingsReady || newArrivalsPending}
          error={newArrivalsError}
          onRetry={() => void refetchNewArrivals()}
          skeleton={<SectionSkeleton />}
        />
      ) : null}

      {homepageSettings?.trendingEnabled !== false ? (
        <HomeFilteredProductSection
          className="bg-white py-8 sm:py-10 lg:py-12"
          title={homepageSettings?.trendingTitle || 'Trending Now'}
          subtitle={homepageSettings?.trendingDescription || 'Most loved this week'}
          to="/shop?collection=trending"
          linkLabel="View All"
          products={trending ?? []}
          loading={!settingsReady || trendingPending}
          error={trendingError}
          onRetry={() => void refetchTrending()}
          skeleton={<SectionSkeleton />}
          autoScroll
        />
      ) : null}

      {homepageSettings?.featuredEnabled !== false &&
      (featuredSectionPending || featuredEdit.length > 0) ? (
        featuredSectionPending ? (
          <section className="bg-[#FFF5F8] py-8 sm:py-10 lg:py-12">
            <div className="sf-container max-w-[1440px]">
              <SectionSkeleton />
            </div>
          </section>
        ) : (
          <FeaturedItemsEdit
            products={featuredEdit}
            title={homepageSettings?.featuredTitle || "This week's edit"}
            description={
              homepageSettings?.featuredDescription ||
              'Four handpicked pieces, refreshed every week.'
            }
          />
        )
      ) : null}

      {homepageSettings?.promoBannerEnabled !== false ? (
        <HomePromoBannerSlider banners={homepageSettings?.promoBanners ?? []} />
      ) : null}

      <HomeCustomSections sections={homepageSettings?.customSections ?? []} />

      <NearViewport rootMargin="360px" minHeight={280}>
        <ShopByStyle />
      </NearViewport>
      <NearViewport rootMargin="360px" minHeight={320}>
        <HomeBeautyGuide />
      </NearViewport>
      <NearViewport rootMargin="400px" minHeight={220}>
        <NewsletterSection />
      </NearViewport>
      <BenefitStrip />
    </div>
  )
}
