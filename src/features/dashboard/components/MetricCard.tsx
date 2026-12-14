import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { TrendingDown, TrendingUp } from 'lucide-react'
import { formatBDT } from '@/lib/format'
import { cn } from '@/lib/utils'

export type MetricTone =
  | 'brand'
  | 'green'
  | 'amber'
  | 'blue'
  | 'slate'
  | 'violet'
  | 'teal'
  | 'red'
  | 'critical'

type MetricCardProps = {
  label: string
  value: number | null | undefined
  icon?: LucideIcon
  tone?: MetricTone
  scope?: string
  loading?: boolean
  error?: boolean
  empty?: boolean
  trend?: number | null
  to?: string
  valueAsCount?: boolean
  size?: 'financial' | 'operational' | 'balance'
  onRetry?: () => void
}

const toneBorder: Record<MetricTone, string> = {
  brand: 'border-[var(--dash-brand)]/25 bg-[var(--dash-surface)]',
  green: 'border-emerald-200/80 bg-[var(--dash-surface)]',
  amber: 'border-amber-200/80 bg-[var(--dash-surface)]',
  blue: 'border-sky-200/80 bg-[var(--dash-surface)]',
  slate: 'border-[var(--dash-border)] bg-[var(--dash-surface)]',
  violet: 'border-violet-200/80 bg-[var(--dash-surface)]',
  teal: 'border-teal-200/80 bg-[var(--dash-surface)]',
  red: 'border-rose-200/80 bg-[var(--dash-surface)]',
  critical: 'border-[var(--dash-red)]/40 bg-rose-50/60',
}

const iconBox: Record<MetricTone, string> = {
  brand: 'bg-[var(--dash-brand)]/10 text-[var(--dash-brand)]',
  green: 'bg-emerald-50 text-[var(--dash-green)]',
  amber: 'bg-amber-50 text-[var(--dash-amber)]',
  blue: 'bg-sky-50 text-[var(--dash-blue)]',
  slate: 'bg-slate-100 text-[var(--dash-muted)]',
  violet: 'bg-violet-50 text-[var(--dash-purple)]',
  teal: 'bg-teal-50 text-[var(--dash-teal)]',
  red: 'bg-rose-50 text-[var(--dash-red)]',
  critical: 'bg-rose-100 text-[var(--dash-red)]',
}

function formatValue(value: number, asCount: boolean) {
  if (asCount) return new Intl.NumberFormat('en-BD').format(value)
  return formatBDT(value)
}

export function MetricCard({
  label,
  value,
  icon: Icon,
  tone = 'slate',
  scope,
  loading,
  error,
  empty,
  trend = null,
  to,
  valueAsCount = false,
  size = 'operational',
  onRetry,
}: MetricCardProps) {
  const resolvedTone = tone === 'critical' || (valueAsCount && (value ?? 0) > 0 && tone === 'red')
    ? tone
    : tone
  const hasTrend = typeof trend === 'number' && Number.isFinite(trend)
  const display =
    loading || error || empty || value == null
      ? null
      : formatValue(value, valueAsCount)

  const body = (
    <div
      className={cn(
        'flex h-full min-h-[88px] flex-col justify-between rounded-[var(--dash-radius-card)] border p-3 shadow-sm',
        toneBorder[resolvedTone],
        size === 'financial' && 'min-h-[104px] p-3.5 sm:p-4',
        to && 'transition hover:border-[var(--dash-brand)]/35',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[12px] font-medium text-[var(--dash-muted)] sm:text-[13px]">{label}</p>
          {scope ? (
            <p className="mt-0.5 text-[11px] text-[var(--dash-muted)]/80">{scope}</p>
          ) : null}
        </div>
        {Icon ? (
          <span
            className={cn(
              'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--dash-radius-control)]',
              iconBox[resolvedTone],
            )}
          >
            <Icon className="h-4 w-4" aria-hidden />
          </span>
        ) : null}
      </div>

      <div className="mt-2 flex items-end justify-between gap-2">
        {loading ? (
          <span className="h-7 w-24 animate-pulse rounded bg-slate-100" aria-busy="true" />
        ) : error ? (
          <button
            type="button"
            className="text-left text-xs font-semibold text-[var(--dash-red)] underline"
            onClick={onRetry}
          >
            Unavailable — Retry
          </button>
        ) : empty ? (
          <span className="text-sm text-[var(--dash-muted)]">No data</span>
        ) : (
          <p
            className={cn(
              'min-w-0 break-words font-semibold tabular-nums tracking-tight text-[var(--dash-text)]',
              size === 'financial' ? 'text-[22px] sm:text-[26px] lg:text-[28px]' : 'text-[18px] sm:text-[20px]',
            )}
            title={display ?? undefined}
          >
            {display}
          </p>
        )}
        {hasTrend && !loading && !error ? (
          <span
            className={cn(
              'inline-flex shrink-0 items-center gap-0.5 text-[11px] font-semibold',
              trend! >= 0 ? 'text-[var(--dash-green)]' : 'text-[var(--dash-red)]',
            )}
          >
            {trend! >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
            {Math.abs(trend!).toFixed(1)}%
          </span>
        ) : null}
      </div>
    </div>
  )

  if (to && !loading && !error) {
    return (
      <Link to={to} className="block min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dash-brand)]">
        {body}
      </Link>
    )
  }
  return <div className="min-w-0">{body}</div>
}
