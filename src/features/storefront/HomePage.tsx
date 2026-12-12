import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { storefrontService } from './storefront.service'
import type { StorefrontProduct } from './storefront.types'
import { HomeHeroShowcase } from './components/HomeHeroShowcase'
import { QuickServiceRail } from './components/QuickServiceRail'
import { BenefitStrip } from './components/BenefitStrip'
import { HomeSectionHeader } from './components/HomeSectionHeader'
import { ProductCard } from './components/ProductCard'
import { ProductCarousel } from './components/ProductCarousel'
import { LimitedCollection } from './components/LimitedCollection'
import { FeaturedCollection } from './components/FeaturedCollection'
import { ShopByStyle } from './components/ShopByStyle'
import { InstagramGallery } from './components/InstagramGallery'
import { NewsletterSection } from './components/NewsletterSection'
import { Skeleton } from '@/components/ui/skeleton'
import { mahiBanners } from './lib/mahi-assets'

function SectionSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
      {Array.from({ length: 5 }).map((_, i) => (
        <Skeleton key={i} className="aspect-[3/4] rounded-2xl" />
      ))}
    </div>
  )
}

function ProductGrid({ products }: { products?: StorefrontProduct[] }) {
  if (!products?.length) return null
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {products.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  )
}

export function HomePage() {
  const { data: newArrivals, isLoading: l1 } = useQuery({
    queryKey: ['storefront', 'new-arrivals'],
    queryFn: () => storefrontService.getNewArrivals(10),
  })
  const { data: trending, isLoading: l2 } = useQuery({
    queryKey: ['storefront', 'trending'],
    queryFn: () => storefrontService.getTrending(12),
  })
  const { data: limited } = useQuery({
    queryKey: ['storefront', 'limited'],
    queryFn: () => storefrontService.getLimited(6),
  })
  const { data: bestSellers, isLoading: l3 } = useQuery({
    queryKey: ['storefront', 'best-sellers'],
    queryFn: () => storefrontService.getBestSellers(10),
  })
  const { data: featured } = useQuery({
    queryKey: ['storefront', 'featured'],
    queryFn: () => storefrontService.getFeatured(8),
  })
  const { data: recent, isLoading: l4 } = useQuery({
    queryKey: ['storefront', 'recent'],
    queryFn: () => storefrontService.getRecentlyAdded(12),
  })

  const beautyEssentials = (featured ?? trending ?? []).slice(0, 8)
  const fashionPicks = (newArrivals ?? []).slice(0, 8)

  return (
    <div className="overflow-x-hidden bg-white">
      <HomeHeroShowcase />
      <QuickServiceRail />

      <section className="bg-white py-8 sm:py-10 lg:py-12">
        <div className="sf-container max-w-[1440px]">
          <HomeSectionHeader
            title="Best Selling Products"
            subtitle="Customer Favorites, Trusted by Thousands."
            to="/shop"
            linkLabel="View All Products"
          />
          {l3 ? <SectionSkeleton /> : <ProductGrid products={bestSellers} />}
          <div className="mt-6 text-center sm:hidden">
            <Link
              to="/shop"
              className="inline-flex rounded-full bg-[#4A0E1A] px-5 py-2.5 text-sm font-semibold text-white"
            >
              View All Products
            </Link>
          </div>
        </div>
      </section>

      <BenefitStrip />

      <section className="bg-[#FFF5F8] py-8 sm:py-10 lg:py-12">
        <div className="sf-container max-w-[1440px]">
          <HomeSectionHeader title="New Arrivals" to="/category/new-arrival" linkLabel="View All" />
          {l1 ? <SectionSkeleton /> : <ProductGrid products={newArrivals} />}
        </div>
      </section>

      {limited && limited.length > 0 ? <LimitedCollection products={limited} /> : null}

      <section className="bg-white py-8 sm:py-10 lg:py-12">
        <div className="sf-container max-w-[1440px]">
          {l2 ? (
            <SectionSkeleton />
          ) : (
            <ProductCarousel
              products={trending ?? []}
              title="Trending Now"
              subtitle="Most loved this week"
              autoScroll
            />
          )}
        </div>
      </section>

      <Link
        to="/shop"
        className="group sf-container block max-w-[1440px] py-4"
        aria-label="Showroom offers"
      >
        <div className="overflow-hidden rounded-2xl shadow-sm ring-1 ring-[#FFC6D8]/70 transition duration-300 group-hover:shadow-md">
          <img
            src={mahiBanners.showroomDesktop}
            alt="Visit Glamorous Gallery by Mahi showrooms"
            className="hidden w-full object-cover transition duration-700 group-hover:scale-[1.01] sm:block"
            loading="lazy"
            decoding="async"
          />
          <img
            src={mahiBanners.freeShippingMobile}
            alt="Visit Glamorous Gallery by Mahi showrooms"
            className="block w-full object-cover sm:hidden"
            loading="lazy"
            decoding="async"
          />
        </div>
      </Link>

      {beautyEssentials.length > 0 ? (
        <section className="bg-[#FFF5F8] py-8 sm:py-10 lg:py-12">
          <div className="sf-container max-w-[1440px]">
            <HomeSectionHeader title="Beauty Essentials" to="/shop" linkLabel="View All" />
            <ProductGrid products={beautyEssentials} />
          </div>
        </section>
      ) : null}

      {fashionPicks.length > 0 ? (
        <section className="bg-white py-8 sm:py-10 lg:py-12">
          <div className="sf-container max-w-[1440px]">
            <HomeSectionHeader title="Fashion Picks" to="/category/dress" linkLabel="View All" />
            <ProductGrid products={fashionPicks} />
          </div>
        </section>
      ) : null}

      {featured && featured.length > 0 ? <FeaturedCollection products={featured} /> : null}

      <ShopByStyle />

      <section className="bg-[#FFF5F8] py-8 sm:py-10 lg:py-12">
        <div className="sf-container max-w-[1440px]">
          {l4 ? (
            <SectionSkeleton />
          ) : (
            <ProductCarousel
              products={recent ?? []}
              title="Recently Added"
              subtitle="Fresh from our shelves"
            />
          )}
        </div>
      </section>

      <InstagramGallery />
      <NewsletterSection />
    </div>
  )
}
