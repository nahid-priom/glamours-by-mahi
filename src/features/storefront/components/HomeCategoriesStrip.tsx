import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { PRODUCT_PLACEHOLDER } from '@/lib/images/image-utils'
import { categoryShopUrl } from '../lib/category-links'
import { fetchHomeCategoryCircles } from '../repositories/menu-categories.repository'
import { CategoryImage } from './CategoryImage'

function formatItemCount(count: number): string {
  if (count >= 100) return `${Math.floor(count / 10) * 10}+ Items`
  if (count >= 20) return `${Math.floor(count / 5) * 5}+ Items`
  return `${count} Items`
}

/**
 * Circular category row — placed before Best Selling.
 * Data comes from live DB categories that have products.
 */
export function HomeCategoriesStrip() {
  const { data: homepage } = useQuery({
    queryKey: ['storefront', 'public-homepage'],
    queryFn: async () => {
      const { homepageService } = await import(
        '@/features/website-settings/services/homepage.service'
      )
      return homepageService.fetchPublic()
    },
    staleTime: 30 * 1000,
  })

  const { data: categories = [], isLoading } = useQuery({
    queryKey: ['storefront', 'home-category-circles'],
    queryFn: fetchHomeCategoryCircles,
    staleTime: 30 * 1000,
  })

  if (homepage && !homepage.categoriesEnabled) return null
  if (!isLoading && categories.length === 0) return null

  // Prefer categories that already have covers; still show others with placeholder.
  const visibleCategories = isLoading
    ? categories
    : [...categories].sort((a, b) => Number(Boolean(b.imageUrl)) - Number(Boolean(a.imageUrl)))

  const title = homepage?.categoriesTitle?.trim() || 'Shop by Category'

  return (
    <section
      className="mt-6 border-y border-[#FFE4ED] bg-[#FFF5F8] py-6 sm:mt-10 sm:py-8 lg:mt-12"
      aria-label="Shop by categories"
    >
      <div className="sf-container max-w-[1440px]">
        <div className="mb-4 flex items-end justify-between gap-3 sm:mb-5">
          <h2 className="font-serif text-2xl font-semibold text-[#4A0E1A] sm:text-3xl">{title}</h2>
          <Link
            to="/shop"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#FF477E] bg-white px-4 py-2 text-sm font-semibold text-[#FF477E] shadow-sm transition hover:bg-[#FFF0F5] hover:text-[#A6094D]"
          >
            View All <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>

        <div className="-mx-1 flex snap-x snap-mandatory gap-0 overflow-x-auto px-1 pb-1 scrollbar-hide">
          {(isLoading
            ? Array.from({ length: 6 }).map((_, i) => ({ id: `sk-${i}` }))
            : visibleCategories
          ).map((item, index) => {
            if (isLoading || !('name' in item)) {
              return (
                <div
                  key={item.id}
                  className="flex w-[28%] min-w-[110px] shrink-0 snap-start flex-col items-center px-3 sm:w-[18%] sm:min-w-[130px] lg:w-[14%] lg:min-w-0"
                >
                  <div className="h-[88px] w-[88px] animate-pulse rounded-full bg-[#FFE4ED] sm:h-[104px] sm:w-[104px]" />
                  <div className="mt-3 h-3 w-16 animate-pulse rounded bg-[#FFE4ED]" />
                  <div className="mt-1.5 h-2.5 w-12 animate-pulse rounded bg-[#FFE4ED]/80" />
                </div>
              )
            }

            const cat = item as (typeof categories)[number]
            const href = categoryShopUrl(cat.slug)
            const imageSrc = cat.imageUrl || PRODUCT_PLACEHOLDER

            return (
              <Link
                key={cat.id}
                to={href}
                className={cn(
                  'group relative flex w-[28%] min-w-[110px] shrink-0 snap-start flex-col items-center px-3 text-center sm:w-[18%] sm:min-w-[130px] lg:w-[14%] lg:min-w-0',
                  index > 0 &&
                    'before:absolute before:left-0 before:top-3 before:h-[72px] before:w-px before:bg-[#FFC6D8] sm:before:h-[88px]',
                )}
              >
                <div className="overflow-hidden rounded-full shadow-[0_8px_24px_-12px_rgba(74,14,26,0.35)] ring-1 ring-[#FFC6D8] transition duration-300 group-hover:-translate-y-0.5 group-hover:shadow-[0_12px_28px_-12px_rgba(74,14,26,0.4)]">
                  <CategoryImage
                    src={imageSrc}
                    alt={cat.name}
                    className="h-[88px] w-[88px] rounded-full sm:h-[104px] sm:w-[104px]"
                    imgClassName="object-cover transition duration-500 group-hover:scale-105"
                  />
                </div>
                <h3 className="mt-3 line-clamp-1 text-sm font-bold text-[#4A0E1A] sm:text-[15px]">
                  {cat.name}
                </h3>
                <p className="mt-0.5 text-[11px] text-[#A6094D]/70 sm:text-xs">
                  {formatItemCount(cat.productCount)}
                </p>
              </Link>
            )
          })}
        </div>
      </div>
    </section>
  )
}
