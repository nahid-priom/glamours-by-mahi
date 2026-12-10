import { Link } from 'react-router-dom'
import { HOME_QUICK_LINKS } from '../lib/mahi-assets'

/** Soft pink strip with side gaps (not full-bleed) + white category pills */
export function QuickServiceRail() {
  return (
    <section className="bg-white py-3 sm:py-5 lg:py-6" aria-label="Shop by category">
      <div className="sf-container max-w-[1440px]">
        <div className="rounded-xl bg-[#FFF5F8] px-2.5 py-3 sm:rounded-2xl sm:px-5 sm:py-5 lg:px-6">
          <div className="flex snap-x snap-mandatory gap-2 overflow-x-auto pb-0.5 scrollbar-hide sm:gap-3 lg:grid lg:grid-cols-6 lg:gap-4 lg:overflow-visible lg:pb-0">
            {HOME_QUICK_LINKS.slice(0, 6).map((item) => (
              <Link
                key={item.label}
                to={item.to}
                className="group flex min-w-[132px] shrink-0 snap-start items-center justify-center gap-2 rounded-xl border border-[#FFC6D8] bg-white px-3 py-2.5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-[#D4AF37] hover:shadow-md sm:min-w-[148px] sm:gap-2.5 sm:rounded-2xl sm:px-4 sm:py-3.5 lg:min-w-0"
              >
                <img
                  src={item.icon}
                  alt=""
                  className="h-6 w-6 object-contain transition duration-200 group-hover:scale-110 sm:h-8 sm:w-8"
                  loading="lazy"
                  decoding="async"
                />
                <span className="whitespace-nowrap text-xs font-semibold text-[#2E2328] group-hover:text-[#A6094D] sm:text-sm">
                  {item.label}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
