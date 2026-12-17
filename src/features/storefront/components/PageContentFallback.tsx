/** Content area only (below the real header) while a page's code chunk downloads. */
import { useLocation } from 'react-router-dom'

const PLACEHOLDER = 'animate-pulse bg-[#FFE4ED]'

function CardRow({ count }: { count: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className={`aspect-[3/4] rounded-2xl ${PLACEHOLDER}`} />
      ))}
    </div>
  )
}

function Heading({ children }: { children: string }) {
  return (
    <h2 className="mb-5 font-serif text-2xl font-semibold text-[#4A0E1A] sm:text-3xl">
      {children}
    </h2>
  )
}

/** Page body while its chunk loads; mirrors the loading layout of the page itself. */
export function PageContentFallback() {
  const { pathname } = useLocation()

  if (pathname !== '/') {
    return (
      <div className="sf-container max-w-[1440px] py-8">
        <CardRow count={10} />
      </div>
    )
  }

  return (
    <div className="bg-white">
      <div className="sf-container max-w-[1440px] pt-3 sm:pt-6 lg:pt-10">
        <div className="aspect-[16/9] min-h-[180px] rounded-2xl bg-[#4A0E1A] sm:aspect-[16/6] sm:min-h-[260px] lg:aspect-auto lg:h-[380px] xl:h-[420px]" />
      </div>
      <section className="mt-6 border-y border-[#FFE4ED] bg-[#FFF5F8] py-6 sm:mt-10 sm:py-8">
        <div className="sf-container max-w-[1440px]">
          <Heading>Shop by Category</Heading>
          <div className="flex gap-2 overflow-hidden">
            {Array.from({ length: 10 }).map((_, i) => (
              <div
                key={i}
                className={`h-[88px] w-[88px] shrink-0 rounded-full sm:h-[104px] sm:w-[104px] ${PLACEHOLDER}`}
              />
            ))}
          </div>
        </div>
      </section>
      <section className="py-8 sm:py-10 lg:py-12">
        <div className="sf-container max-w-[1440px]">
          <Heading>Best Selling Products</Heading>
          <CardRow count={5} />
        </div>
      </section>
    </div>
  )
}
