import { Link } from 'react-router-dom'
import { HOME_QUICK_LINKS } from '../lib/mahi-assets'

/** Soft pink strip with side gaps (not full-bleed) + white category pills */
export function QuickServiceRail() {
  return (
    <section className="bg-white py-5 sm:py-6" aria-label="Shop by category">
      <div className="sf-container max-w-[1440px]">
        <div className="rounded-2xl bg-[#FFF5F8] px-3 py-4 sm:px-5 sm:py-5 lg:px-6">
          <div className="flex gap-3 overflow-x-auto pb-1 scrollbar-hide lg:grid lg:grid-cols-6 lg:gap-4 lg:overflow-visible lg:pb-0">
            {HOME_QUICK_LINKS.slice(0, 6).map((item) => (
              <Link
                key={item.label}
                to={item.to}
                className="group flex min-w-[148px] shrink-0 items-center justify-center gap-2.5 rounded-2xl border border-[#FFC6D8] bg-white px-4 py-3.5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-[#D4AF37] hover:shadow-md lg:min-w-0"
              >
                <img
                  src={item.icon}
                  alt=""
                  className="h-8 w-8 object-contain transition duration-200 group-hover:scale-110"
                  loading="lazy"
                  decoding="async"
                />
                <span className="whitespace-nowrap text-sm font-semibold text-[#2E2328] group-hover:text-[#A6094D]">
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
