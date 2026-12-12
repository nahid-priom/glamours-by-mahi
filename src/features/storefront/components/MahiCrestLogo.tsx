import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { brandConfig } from '@/config/brand'
import { mahiDecor } from '../lib/mahi-assets'

/** Logo for burgundy header bar — white MAHI + gold tagline (color theme) */
export function MahiCrestLogo({ className }: { className?: string }) {
  return (
    <Link
      to="/"
      aria-label={`${brandConfig.name} — home`}
      className={cn(
        'flex shrink-0 items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]/50',
        className,
      )}
    >
      <img
        src={mahiDecor.goldCrown}
        alt=""
        className="hidden h-9 w-9 shrink-0 drop-shadow sm:block sm:h-10 sm:w-10"
        aria-hidden
      />
      <div className="min-w-0 text-left leading-none">
        <p className="truncate text-[7px] font-semibold uppercase tracking-[0.18em] text-white/90 sm:text-[9px] sm:tracking-[0.24em]">
          Glamorous Gallery By
        </p>
        <p className="mt-0.5 font-serif text-[18px] font-bold tracking-[0.14em] text-white sm:text-[26px] sm:tracking-[0.16em]">
          MAHI
        </p>
        <p className="mt-0.5 flex items-center gap-1 text-[6px] font-medium uppercase tracking-[0.14em] text-[#D4AF37] sm:mt-1 sm:gap-1.5 sm:text-[8px] sm:tracking-[0.2em]">
          <span className="hidden h-px w-3 bg-[#D4AF37]/70 sm:block" aria-hidden />
          <span className="truncate">Luxury · Beauty · Elegance</span>
          <span className="hidden h-px w-3 bg-[#D4AF37]/70 sm:block" aria-hidden />
        </p>
      </div>
    </Link>
  )
}
