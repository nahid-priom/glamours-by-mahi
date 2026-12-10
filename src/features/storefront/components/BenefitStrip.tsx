import { Headphones, RefreshCcw, ShieldCheck, Truck } from 'lucide-react'
import { mahiDecor } from '../lib/mahi-assets'

const BENEFITS = [
  { icon: Truck, title: 'Free Shipping', desc: 'Orders over ৳3,000' },
  { icon: ShieldCheck, title: '100% Authentic', desc: 'Verified brands only' },
  { icon: RefreshCcw, title: 'Easy Return', desc: 'Hassle-free exchange' },
  { icon: Headphones, title: 'Dedicated Support', desc: 'We are here to help' },
] as const

/** Soft pink trust bar with floral corners — matches reference footer strip */
export function BenefitStrip() {
  return (
    <section
      className="relative overflow-hidden border-t border-[#FFC6D8] bg-[#FFEEF4]"
      aria-label="Shopping benefits"
    >
      <img
        src={mahiDecor.pinkFlower}
        alt=""
        className="pointer-events-none absolute bottom-0 left-0 h-24 w-24 opacity-70 sm:h-32 sm:w-32"
        aria-hidden
      />
      <img
        src={mahiDecor.pinkFlower}
        alt=""
        className="pointer-events-none absolute bottom-0 right-0 h-24 w-24 scale-x-[-1] opacity-70 sm:h-32 sm:w-32"
        aria-hidden
      />

      <div className="sf-container relative z-[1] max-w-[1440px] py-7 sm:py-9">
        <div className="mx-auto grid max-w-5xl grid-cols-2 gap-y-6 sm:grid-cols-4 sm:gap-4">
          {BENEFITS.map(({ icon: Icon, title, desc }) => (
            <div key={title} className="flex flex-col items-center gap-2 px-2 text-center">
              <div className="grid h-12 w-12 place-items-center rounded-full border border-[#FFC6D8] bg-white text-[#4A0E1A] shadow-sm transition hover:scale-105 hover:text-[#A6094D]">
                <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#2E2328]">{title}</h3>
                <p className="mt-0.5 text-xs text-[#71616A]">{desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
