import { Star } from 'lucide-react'
import { cn } from '@/lib/utils'

export function StarPicker({
  value,
  onChange,
  size = 'md',
  readOnly,
}: {
  value: number
  onChange?: (rating: number) => void
  size?: 'sm' | 'md' | 'lg'
  readOnly?: boolean
}) {
  const px = size === 'sm' ? 'h-3.5 w-3.5' : size === 'lg' ? 'h-6 w-6' : 'h-5 w-5'

  return (
    <div className="inline-flex items-center gap-0.5" role={readOnly ? 'img' : 'radiogroup'}>
      {Array.from({ length: 5 }).map((_, index) => {
        const rating = index + 1
        const filled = rating <= value
        if (readOnly) {
          return (
            <Star
              key={rating}
              className={cn(
                px,
                filled ? 'fill-amber-400 text-amber-400' : 'fill-[#E5E7EB] text-[#E5E7EB]',
              )}
              aria-hidden
            />
          )
        }
        return (
          <button
            key={rating}
            type="button"
            role="radio"
            aria-checked={value === rating}
            aria-label={`${rating} star${rating === 1 ? '' : 's'}`}
            onClick={() => onChange?.(rating)}
            className="rounded p-0.5 transition hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sf-primary)]"
          >
            <Star
              className={cn(
                px,
                filled ? 'fill-amber-400 text-amber-400' : 'fill-[#E5E7EB] text-[#E5E7EB]',
              )}
            />
          </button>
        )
      })}
    </div>
  )
}
