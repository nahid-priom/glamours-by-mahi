import { Link } from 'react-router-dom'
import { AlertTriangle, Info, ShieldAlert } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { DashboardAlert } from '../repositories/dashboard.repository'
import { DashboardPanel } from './DashboardPanel'

const iconFor = {
  critical: ShieldAlert,
  warning: AlertTriangle,
  info: Info,
} as const

const toneFor = {
  critical: 'bg-rose-50 text-[var(--dash-red)]',
  warning: 'bg-amber-50 text-[var(--dash-amber)]',
  info: 'bg-sky-50 text-[var(--dash-blue)]',
} as const

type Props = {
  alerts: DashboardAlert[]
  loading?: boolean
  error?: boolean
  onRetry?: () => void
  filterSuffix?: string
}

export function BusinessAlertsPanel({ alerts, loading, error, onRetry, filterSuffix = '' }: Props) {
  return (
    <DashboardPanel
      title="Business Alerts"
      scope="Verified signals only"
      action={{ label: 'Inventory', to: `/inventory/low-stock${filterSuffix}` }}
      loading={loading}
      error={error}
      onRetry={onRetry}
    >
      {alerts.length === 0 ? (
        <p className="text-sm text-[var(--dash-muted)]">No active alerts for this scope.</p>
      ) : (
        <ul className="space-y-2">
          {alerts.map((a) => {
            const Icon = iconFor[a.severity]
            return (
              <li key={a.id}>
                <Link
                  to={`${a.href}${filterSuffix && !a.href.includes('?') ? filterSuffix : filterSuffix ? `&${filterSuffix.slice(1)}` : ''}`}
                  className="flex items-start gap-2.5 rounded-[var(--dash-radius-control)] px-2 py-2 transition hover:bg-[var(--dash-canvas)]"
                >
                  <span className={cn('mt-0.5 inline-flex rounded-lg p-1.5', toneFor[a.severity])}>
                    <Icon className="h-3.5 w-3.5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-[var(--dash-text)]">{a.title}</span>
                    <span className="block text-[11px] text-[var(--dash-muted)]">{a.detail}</span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </DashboardPanel>
  )
}
