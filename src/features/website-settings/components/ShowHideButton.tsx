import { Eye, EyeOff } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Clear Show / Hide (or Open / Close) control. */
export function ShowHideButton({
  showing,
  onToggle,
  showLabel = 'Show',
  hideLabel = 'Hide',
  className,
  size = 'sm',
  withIcon = true,
}: {
  showing: boolean
  onToggle: () => void
  showLabel?: string
  hideLabel?: string
  className?: string
  size?: 'xs' | 'sm' | 'md'
  withIcon?: boolean
}) {
  const iconClass =
    size === 'xs' ? 'h-3 w-3' : size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onToggle()
      }}
      aria-pressed={showing}
      className={cn(
        'inline-flex shrink-0 items-center rounded-full font-semibold transition',
        size === 'xs' && 'gap-1 px-2 py-0.5 text-[10px] leading-none',
        size === 'sm' && 'gap-1.5 px-3 py-1.5 text-xs',
        size === 'md' && 'gap-1.5 px-3.5 py-2 text-sm',
        // Visible / open → grey “Hide/Close”. Hidden / closed → pink “Show/Open”.
        showing
          ? 'bg-slate-100 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-200/80'
          : 'bg-[var(--sf-primary-soft)] text-[var(--sf-primary)] ring-1 ring-[var(--sf-border)] hover:bg-[#FFE4ED]',
        className,
      )}
    >
      {withIcon ? (
        showing ? (
          <EyeOff className={iconClass} aria-hidden />
        ) : (
          <Eye className={iconClass} aria-hidden />
        )
      ) : null}
      {showing ? hideLabel : showLabel}
    </button>
  )
}
