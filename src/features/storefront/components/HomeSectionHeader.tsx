import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { mahiDecor } from '../lib/mahi-assets'

export function HomeSectionHeader({
  title,
  subtitle,
  to,
  linkLabel = 'View All Products',
  withCrown = true,
}: {
  title: string
  subtitle?: string
  to: string
  linkLabel?: string
  withCrown?: boolean
}) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4 sm:mb-8">
      <div>
        <div className="flex items-center gap-2.5">
          {withCrown ? (
            <img
              src={mahiDecor.goldCrown}
              alt=""
              className="h-8 w-8 shrink-0 drop-shadow-sm sm:h-9 sm:w-9"
              aria-hidden
            />
          ) : null}
          <h2 className="font-serif text-2xl font-semibold text-[#4A0E1A] sm:text-3xl">{title}</h2>
        </div>
        {subtitle ? (
          <p className="mt-1 text-sm text-[#71616A] sm:pl-[2.65rem]">{subtitle}</p>
        ) : null}
      </div>
      <Link
        to={to}
        className="hidden items-center gap-1.5 text-sm font-semibold text-[#A6094D] transition hover:text-[#4A0E1A] sm:inline-flex"
      >
        {linkLabel} <ArrowRight className="h-4 w-4" aria-hidden />
      </Link>
    </div>
  )
}
