import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'

type DashboardPanelProps = {
  title: string
  scope?: string
  action?: { label: string; to: string }
  loading?: boolean
  error?: boolean
  onRetry?: () => void
  className?: string
  bodyClassName?: string
  children: React.ReactNode
}

export function DashboardPanel({
  title,
  scope,
  action,
  loading,
  error,
  onRetry,
  className,
  bodyClassName,
  children,
}: DashboardPanelProps) {
  return (
    <section
      className={cn(
        'flex min-h-0 min-w-0 flex-col overflow-hidden rounded-[var(--dash-radius-card)] border border-[var(--dash-border)] bg-[var(--dash-surface)] shadow-sm',
        className,
      )}
    >
      <header className="flex items-start justify-between gap-2 border-b border-[var(--dash-border)] px-3 py-2.5 sm:px-4">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-[var(--dash-text)] sm:text-base">{title}</h2>
          {scope ? <p className="mt-0.5 text-[11px] text-[var(--dash-muted)]">{scope}</p> : null}
        </div>
        {action ? (
          <Link
            to={action.to}
            className="shrink-0 text-xs font-semibold text-[var(--dash-brand)] hover:underline"
          >
            {action.label}
          </Link>
        ) : null}
      </header>
      <div className={cn('min-h-0 flex-1 p-3 sm:p-4', bodyClassName)}>
        {loading ? (
          <div className="space-y-2" aria-busy="true">
            <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100" />
            <div className="h-4 w-1/2 animate-pulse rounded bg-slate-100" />
            <div className="h-4 w-3/4 animate-pulse rounded bg-slate-100" />
          </div>
        ) : error ? (
          <div className="text-sm text-[var(--dash-red)]">
            Could not load this panel.{' '}
            {onRetry ? (
              <button type="button" className="font-semibold underline" onClick={onRetry}>
                Retry
              </button>
            ) : null}
          </div>
        ) : (
          children
        )}
      </div>
    </section>
  )
}
