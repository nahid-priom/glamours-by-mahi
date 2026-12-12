import { Headphones, RefreshCcw, ShieldCheck, Truck } from 'lucide-react'
import { mahiDecor } from '../lib/mahi-assets'

const BENEFITS = [
  { icon: Truck, title: 'Free Shipping', desc: 'Across Bangladesh' },
  { icon: ShieldCheck, title: '100% Authentic', desc: 'Genuine & Trusted Products' },
  { icon: RefreshCcw, title: 'Easy Return', desc: '7 Days Hassle-Free Return' },
  { icon: Headphones, title: 'Dedicated Support', desc: "We're Always Here for You" },
] as const

/** Soft pink trust bar with floral corners — matches reference strip */
export function BenefitStrip() {
  return (
    <section
      className="relative overflow-hidden bg-[#FFEEF4]"
      aria-label="Shopping benefits"
    >
      <img
        src={mahiDecor.pinkFlower}
        alt=""
        className="pointer-events-none absolute bottom-0 left-0 h-28 w-28 opacity-80 sm:h-36 sm:w-36"
        aria-hidden
      />
      <img
        src={mahiDecor.pinkFlower}
        alt=""
        className="pointer-events-none absolute bottom-0 right-0 h-28 w-28 scale-x-[-1] opacity-80 sm:h-36 sm:w-36"
        aria-hidden
      />

      <div className="sf-container relative z-[1] max-w-[1440px] py-8 sm:py-10">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-0 lg:grid-cols-4">
          {BENEFITS.map(({ icon: Icon, title, desc }, index) => (
            <div
              key={title}
              className={
                'flex items-center gap-3 px-4 sm:px-5 ' +
                (index > 0
                  ? 'sm:border-l sm:border-[#E8C8D4] '
                  : '') +
                (index === 2 ? 'sm:border-l-0 lg:border-l ' : '')
              }
            >
              <Icon
                className="h-7 w-7 shrink-0 text-[#4A0E1A] sm:h-8 sm:w-8"
                strokeWidth={1.6}
                aria-hidden
              />
              <div className="min-w-0">
                <h3 className="text-sm font-bold leading-snug text-[#2E2328] sm:text-[15px]">
                  {title}
                </h3>
                <p className="mt-0.5 text-xs text-[#71616A] sm:text-[13px]">{desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
