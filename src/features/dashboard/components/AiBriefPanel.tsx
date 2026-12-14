import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { formatBDT } from '@/lib/format'
import { useAuth } from '@/features/auth/auth.context'
import { aiService } from '@/features/ai-studio/services/ai.service'
import type { DashboardOverview } from '../repositories/dashboard.repository'
import { DashboardPanel } from './DashboardPanel'

type Props = {
  data: DashboardOverview | undefined
  loading?: boolean
  error?: boolean
  onRetry?: () => void
  periodLabel: string
}

/** Deterministic brief from verified overview KPIs — never invents accounting figures. */
export function AiBriefPanel({ data, loading, error, onRetry, periodLabel }: Props) {
  const { profile } = useAuth()
  const orgId = profile?.organization_id

  const settingsQ = useQuery({
    queryKey: ['ai-settings-brief', orgId],
    queryFn: () => aiService.fetchSettings(orgId!),
    enabled: Boolean(orgId),
    staleTime: 60_000,
    retry: false,
  })

  const configured = Boolean(settingsQ.data?.enabled)
  const settingsError = settingsQ.isError

  const bullets = useMemo(() => {
    if (!data) return []
    const k = data.kpis
    const lines: string[] = [
      `Period ${periodLabel}: net sales ${formatBDT(k.todaySales)}, collection ${formatBDT(k.todayCollection)}, expenses ${formatBDT(k.todayExpenses)}, net profit ${formatBDT(k.profitToday ?? 0)}.`,
      `Operations: ${k.onlineOrders ?? 0} online orders, ${k.parcelsSent ?? 0} parcels sent (dispatch), ${k.productsSold ?? 0} units sold net, ${k.returnsToday ?? 0} returns.`,
      `Balances (as of now): customer due ${formatBDT(k.customerDue)}, supplier due ${formatBDT(k.supplierDue)}, supplier advance ${formatBDT(k.supplierAdvance ?? 0)}, ${k.totalProducts ?? 0} active products.`,
    ]
    if ((k.negativeStockCount ?? 0) > 0) {
      lines.push(`Critical: ${k.negativeStockCount} variant(s) with negative available stock — review inventory before enabling hard oversell locks.`)
    } else if (k.lowStockCount > 0) {
      lines.push(`${k.lowStockCount} product(s) at or below reorder level.`)
    }
    if (data.topProducts[0]) {
      lines.push(`Top seller: ${data.topProducts[0].name} (${data.topProducts[0].qty} units, ${formatBDT(data.topProducts[0].revenue)}).`)
    }
    return lines
  }, [data, periodLabel])

  return (
    <DashboardPanel
      title="AI Business Brief"
      scope="Summarizes verified dashboard fields only"
      action={{ label: 'AI Studio', to: '/ai/dashboard' }}
      loading={loading || settingsQ.isLoading}
      error={error}
      onRetry={onRetry}
    >
      {settingsError || (!configured && !settingsQ.isLoading) ? (
        <div className="space-y-2 text-sm text-[var(--dash-muted)]">
          <p>AI Studio is not configured for this organization.</p>
          <Link to="/ai/settings" className="font-semibold text-[var(--dash-brand)] hover:underline">
            Configure AI settings
          </Link>
          {bullets.length ? (
            <div className="mt-3 rounded-[var(--dash-radius-control)] border border-dashed border-[var(--dash-border)] p-3">
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--dash-muted)]">
                Local KPI summary
              </p>
              <ul className="list-disc space-y-1.5 pl-4 text-[13px] text-[var(--dash-text)]">
                {bullets.map((b) => (
                  <li key={b.slice(0, 48)}>{b}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : (
        <ul className="list-disc space-y-2 pl-4 text-[13px] leading-relaxed text-[var(--dash-text)]">
          {bullets.map((b) => (
            <li key={b.slice(0, 48)}>{b}</li>
          ))}
          {!bullets.length ? (
            <li className="list-none text-[var(--dash-muted)]">Load dashboard metrics to generate a brief.</li>
          ) : null}
        </ul>
      )}
    </DashboardPanel>
  )
}
