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
        <p className="text-[8px] font-semibold uppercase tracking-[0.24em] text-white/90 sm:text-[9px]">
          Glamorous Gallery By
        </p>
        <p className="mt-0.5 font-serif text-[22px] font-bold tracking-[0.16em] text-white sm:text-[26px]">
          MAHI
        </p>
        <p className="mt-1 flex items-center gap-1.5 text-[7px] font-medium uppercase tracking-[0.2em] text-[#D4AF37] sm:text-[8px]">
          <span className="hidden h-px w-3 bg-[#D4AF37]/70 sm:block" aria-hidden />
          Luxury · Beauty · Elegance
          <span className="hidden h-px w-3 bg-[#D4AF37]/70 sm:block" aria-hidden />
        </p>
      </div>
    </Link>
  )
}
