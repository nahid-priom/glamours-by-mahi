import { Star } from 'lucide-react'
import { cn } from '@/lib/utils'

function formatReviewCount(count: number): string {
  try {
    return new Intl.NumberFormat('en-US').format(count)
  } catch {
    return String(count)
  }
}

function StarSlot({ fill }: { fill: number }) {
  const pct = Math.max(0, Math.min(1, fill))
  return (
    <span className="relative inline-block h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5">
      <Star
        className="absolute inset-0 h-full w-full fill-[#E5E7EB] text-[#E5E7EB]"
        strokeWidth={1.5}
        aria-hidden
      />
      {pct > 0 ? (
        <span
          className="absolute inset-0 overflow-hidden"
          style={{ width: `${pct * 100}%` }}
        >
          <Star
            className="h-3 w-3 fill-amber-400 text-amber-400 sm:h-3.5 sm:w-3.5"
            strokeWidth={1.5}
            aria-hidden
          />
        </span>
      ) : null}
    </span>
  )
}

/** Product card / PDP — stars + average + (count); always shown (0.0 / 0 when none). */
export function ProductRatingLine({
  rating,
  count,
  className,
}: {
  rating: number
  count: number
  className?: string
}) {
  const safeCount = Math.max(0, Number.isFinite(count) ? count : 0)
  const safeRating =
    safeCount > 0 && Number.isFinite(rating) && rating > 0 ? rating : 0

  return (
    <div
      className={cn('flex flex-wrap items-center gap-1.5', className)}
      aria-label={
        safeCount > 0
          ? `${safeRating.toFixed(1)} out of 5, ${safeCount} ratings`
          : 'No ratings yet'
      }
    >
      <div className="flex items-center gap-px" aria-hidden>
        {Array.from({ length: 5 }).map((_, i) => (
          <StarSlot key={i} fill={safeRating - i} />
        ))}
      </div>
      <span className="text-[11px] font-medium text-[#71616A] sm:text-xs">
        {safeRating.toFixed(1)}
      </span>
      <span className="text-[11px] text-[#9A8A92] sm:text-xs">
        ({formatReviewCount(safeCount)})
      </span>
    </div>
  )
}
