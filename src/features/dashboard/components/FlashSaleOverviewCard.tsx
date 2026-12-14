import { Link } from 'react-router-dom'
import { formatBDT } from '@/lib/format'
import { DashboardPanel } from './DashboardPanel'

type Props = {
  overview: {
    available: boolean
    metricsAvailable?: boolean
    reason?: string
    enabled?: boolean
    title?: string
    endsAt?: string | null
    linkUrl?: string
    activeCampaigns: number
    unitsSold: number | null
    revenue: number | null
  }
  loading?: boolean
  error?: boolean
  onRetry?: () => void
}

export function FlashSaleOverviewCard({ overview, loading, error, onRetry }: Props) {
  const endsLabel = overview.endsAt
    ? new Date(overview.endsAt).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' })
    : null

  return (
    <DashboardPanel
      title="Flash Sale Overview"
      scope="Homepage countdown config"
      action={{ label: 'Homepage', to: '/website/homepage' }}
      loading={loading}
      error={error}
      onRetry={onRetry}
    >
      {!overview.available ? (
        <div className="space-y-2 text-sm text-[var(--dash-muted)]">
          <p>Flash sale configuration unavailable.</p>
          <p className="text-[12px]">{overview.reason ?? 'No homepage flash settings for this organization.'}</p>
          <Link to="/website/homepage" className="inline-block font-semibold text-[var(--dash-brand)] hover:underline">
            Manage homepage promotions
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <div className="rounded-lg bg-[var(--dash-canvas)] p-2 text-center">
              <dt className="text-[11px] text-[var(--dash-muted)]">Status</dt>
              <dd className="text-sm font-semibold text-[var(--dash-text)]">
                {overview.activeCampaigns > 0 ? 'Live' : overview.enabled ? 'Enabled (ended)' : 'Off'}
              </dd>
            </div>
            <div className="rounded-lg bg-[var(--dash-canvas)] p-2 text-center">
              <dt className="text-[11px] text-[var(--dash-muted)]">Title</dt>
              <dd className="truncate text-sm font-semibold text-[var(--dash-text)]">
                {overview.title || 'Mahi Flash'}
              </dd>
            </div>
            <div className="rounded-lg bg-[var(--dash-canvas)] p-2 text-center sm:col-span-1 col-span-2">
              <dt className="text-[11px] text-[var(--dash-muted)]">Ends (Dhaka)</dt>
              <dd className="text-[12px] font-semibold text-[var(--dash-text)]">{endsLabel ?? '—'}</dd>
            </div>
          </dl>

          {!overview.metricsAvailable ? (
            <div className="rounded-[var(--dash-radius-control)] border border-dashed border-[var(--dash-border)] p-3 text-[12px] text-[var(--dash-muted)]">
              <p className="font-semibold text-[var(--dash-text)]">Order / revenue metrics unavailable</p>
              <p className="mt-1">
                {overview.reason ??
                  'Homepage flash is a countdown banner only — no campaign order ledger exists yet.'}
              </p>
              <p className="mt-2 tabular-nums">
                Units: <span className="font-medium">Unavailable</span>
                <span className="mx-2 text-[var(--dash-border)]">·</span>
                Revenue:{' '}
                <span className="font-medium">
                  {overview.revenue == null ? 'Unavailable' : formatBDT(overview.revenue)}
                </span>
              </p>
            </div>
          ) : (
            <dl className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-lg bg-[var(--dash-canvas)] p-2">
                <dt className="text-[11px] text-[var(--dash-muted)]">Units</dt>
                <dd className="text-lg font-semibold text-[var(--dash-text)]">
                  {overview.unitsSold ?? '—'}
                </dd>
              </div>
              <div className="rounded-lg bg-[var(--dash-canvas)] p-2">
                <dt className="text-[11px] text-[var(--dash-muted)]">Revenue</dt>
                <dd className="text-sm font-semibold text-[var(--dash-text)]">
                  {overview.revenue == null ? '—' : formatBDT(overview.revenue)}
                </dd>
              </div>
            </dl>
          )}
        </div>
      )}
    </DashboardPanel>
  )
}
