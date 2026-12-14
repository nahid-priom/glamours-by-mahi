import { Link } from 'react-router-dom'
import { formatBDT } from '@/lib/format'
import { DashboardPanel } from './DashboardPanel'

type Props = {
  overview: {
    available: boolean
    reason?: string
    activeCampaigns: number
    unitsSold: number
    revenue: number
  }
  loading?: boolean
  error?: boolean
  onRetry?: () => void
}

export function FlashSaleOverviewCard({ overview, loading, error, onRetry }: Props) {
  return (
    <DashboardPanel
      title="Flash Sale Overview"
      scope="Homepage campaigns"
      action={{ label: 'Homepage', to: '/website/homepage' }}
      loading={loading}
      error={error}
      onRetry={onRetry}
    >
      {!overview.available ? (
        <div className="space-y-2 text-sm text-[var(--dash-muted)]">
          <p>Flash sale metrics unavailable.</p>
          <p className="text-[12px]">{overview.reason ?? 'No campaign ledger wired yet.'}</p>
          <Link to="/website/homepage" className="inline-block font-semibold text-[var(--dash-brand)] hover:underline">
            Manage homepage promotions
          </Link>
        </div>
      ) : (
        <dl className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-[var(--dash-canvas)] p-2">
            <dt className="text-[11px] text-[var(--dash-muted)]">Active</dt>
            <dd className="text-lg font-semibold text-[var(--dash-text)]">{overview.activeCampaigns}</dd>
          </div>
          <div className="rounded-lg bg-[var(--dash-canvas)] p-2">
            <dt className="text-[11px] text-[var(--dash-muted)]">Units</dt>
            <dd className="text-lg font-semibold text-[var(--dash-text)]">{overview.unitsSold}</dd>
          </div>
          <div className="rounded-lg bg-[var(--dash-canvas)] p-2">
            <dt className="text-[11px] text-[var(--dash-muted)]">Revenue</dt>
            <dd className="text-sm font-semibold text-[var(--dash-text)]">{formatBDT(overview.revenue)}</dd>
          </div>
        </dl>
      )}
    </DashboardPanel>
  )
}
