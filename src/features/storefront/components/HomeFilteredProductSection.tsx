import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
import type { StorefrontProduct } from '../storefront.types'
import { getDisplayCategory } from '../utils/product-display'
import { HomeSectionHeader } from './HomeSectionHeader'
import { ProductCarousel } from './ProductCarousel'

function uniqueCategories(products: StorefrontProduct[]): string[] {
  const seen = new Set<string>()
  const ordered: string[] = []
  for (const product of products) {
    const name = getDisplayCategory(product)
    if (!name || seen.has(name)) continue
    seen.add(name)
    ordered.push(name)
  }
  return ordered
}

export function HomeSectionCategoryFilters({
  categories,
  active,
  onChange,
}: {
  categories: string[]
  active: string | null
  onChange: (next: string | null) => void
}) {
  if (categories.length < 2) return null

  return (
    <div
      className="mb-5 flex flex-nowrap gap-2 overflow-x-auto overscroll-x-contain pb-1 [-ms-overflow-style:none] [scrollbar-width:none] sm:mb-6 [&::-webkit-scrollbar]:hidden"
      role="tablist"
      aria-label="Filter by category"
    >
      <button
        type="button"
        onClick={() => onChange(null)}
        className={cn(
          'shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm',
          active == null
            ? 'bg-[#4A0E1A] text-white shadow-sm'
            : 'border border-[#4A0E1A]/25 bg-white text-[#4A0E1A] hover:border-[#4A0E1A] hover:bg-[#4A0E1A]/5',
        )}
      >
        All
      </button>
      {categories.map((category) => {
        const selected = active === category
        return (
          <button
            key={category}
            type="button"
            onClick={() => onChange(selected ? null : category)}
            className={cn(
              'shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm',
              selected
                ? 'bg-[#4A0E1A] text-white shadow-sm'
                : 'border border-[#4A0E1A]/25 bg-white text-[#4A0E1A] hover:border-[#4A0E1A] hover:bg-[#4A0E1A]/5',
            )}
          >
            {category}
          </button>
        )
      })}
    </div>
  )
}

export function HomeFilteredProductSection({
  title,
  subtitle,
  to,
  linkLabel,
  products,
  loading,
  error = false,
  onRetry,
  skeleton,
  autoScroll = false,
  className,
  mobileLinkClassName,
}: {
  title: string
  subtitle?: string
  to: string
  linkLabel: string
  products: StorefrontProduct[]
  loading?: boolean
  /** True when the catalog query failed — never treat as a genuine empty catalog. */
  error?: boolean
  onRetry?: () => void
  skeleton: ReactNode
  autoScroll?: boolean
  className?: string
  mobileLinkClassName?: string
}) {
  const categories = useMemo(() => uniqueCategories(products), [products])
  const [activeCategory, setActiveCategory] = useState<string | null>(null)

  useEffect(() => {
    if (activeCategory && !categories.includes(activeCategory)) {
      setActiveCategory(null)
    }
  }, [activeCategory, categories])

  const filtered = useMemo(() => {
    if (!activeCategory) return products
    return products.filter((p) => getDisplayCategory(p) === activeCategory)
  }, [products, activeCategory])

  // Genuine empty (success, no items): hide merchandising section.
  // Errors must remain visible with retry — never silent null.
  if (!loading && !error && products.length === 0) return null

  return (
    <section className={className}>
      <div className="sf-container max-w-[1440px]">
        <HomeSectionHeader
          title={title}
          subtitle={subtitle}
          to={to}
          linkLabel={linkLabel}
          withCrown={false}
        />
        <HomeSectionCategoryFilters
          categories={categories}
          active={activeCategory}
          onChange={setActiveCategory}
        />
        {loading ? (
          skeleton
        ) : error ? (
          <div className="rounded-2xl border border-dashed border-[#FFC6D8] bg-white/70 px-4 py-10 text-center">
            <p className="text-sm text-[#71616A]">
              Products couldn&apos;t load right now. This is not an empty catalog.
            </p>
            {onRetry ? (
              <button
                type="button"
                onClick={onRetry}
                className="mt-3 inline-flex rounded-full border border-[#FF477E] bg-white px-4 py-2 text-sm font-semibold text-[#FF477E]"
              >
                Retry
              </button>
            ) : null}
          </div>
        ) : (
          <ProductCarousel
            products={filtered}
            autoScroll={autoScroll}
            eagerImageCount={2}
          />
        )}
        <div className="mt-6 text-center sm:hidden">
          <Link
            to={to}
            className={
              mobileLinkClassName ??
              'inline-flex items-center gap-1.5 rounded-full border border-[#FF477E] bg-white px-5 py-2.5 text-sm font-semibold text-[#FF477E]'
            }
          >
            {linkLabel}
          </Link>
        </div>
      </div>
    </section>
  )
}
