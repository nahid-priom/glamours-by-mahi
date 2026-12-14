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
  const generatedAt = data?.refreshedAt
    ? new Date(data.refreshedAt).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' })
    : null

  const bullets = useMemo(() => {
    if (!data) return []
    const k = data.kpis
    const lines: string[] = [
      `Period ${periodLabel}: net sales ${formatBDT(k.todaySales)}, collection ${formatBDT(k.todayCollection)}, expenses ${formatBDT(k.todayExpenses)}, net profit ${formatBDT(k.profitToday ?? 0)}.`,
      `Operations: ${k.onlineOrders ?? 0} online orders, ${k.parcelsSent ?? 0} parcels sent (dispatch), ${k.productsSold ?? 0} units sold net, ${k.returnsToday ?? 0} returns.`,
      `Balances (as of now): customer due ${formatBDT(k.customerDue)}, supplier due ${formatBDT(k.supplierDue)}, supplier advance ${formatBDT(k.supplierAdvance ?? 0)}, ${k.totalProducts ?? 0} active products.`,
    ]
    if ((k.negativeStockCount ?? 0) > 0) {
      lines.push(
        `Critical: ${k.negativeStockCount} variant(s) with negative available stock — review inventory before enabling hard oversell locks.`,
      )
    } else if (k.lowStockCount > 0) {
      lines.push(`${k.lowStockCount} product(s) at or below reorder level.`)
    }
    if (data.topProducts[0]) {
      lines.push(
        `Top seller: ${data.topProducts[0].name} (${data.topProducts[0].qty} units, ${formatBDT(data.topProducts[0].revenue)}).`,
      )
    }
    return lines
  }, [data, periodLabel])

  return (
    <DashboardPanel
      title="AI Business Brief"
      scope="Verified dashboard metrics only · no invented figures"
      action={{ label: 'AI Studio', to: '/ai/dashboard' }}
      loading={loading || settingsQ.isLoading}
      error={error}
      onRetry={onRetry}
    >
      <div className="mb-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[var(--dash-muted)]">
        <span>Data period: {periodLabel}</span>
        {generatedAt ? <span>Snapshot: {generatedAt} (Asia/Dhaka)</span> : null}
      </div>

      {settingsError || (!configured && !settingsQ.isLoading) ? (
        <div className="space-y-2 text-sm text-[var(--dash-muted)]">
          <p>Server-side AI text analysis is not configured. Showing verified KPI summary only.</p>
          <Link to="/ai/settings" className="font-semibold text-[var(--dash-brand)] hover:underline">
            Configure AI settings
          </Link>
        </div>
      ) : (
        <p className="mb-2 text-[12px] text-[var(--dash-muted)]">
          AI Studio enabled — brief below uses the same verified overview payload (no separate invented metrics).
        </p>
      )}

      {bullets.length ? (
        <ul className="mt-2 list-disc space-y-2 pl-4 text-[13px] leading-relaxed text-[var(--dash-text)]">
          {bullets.map((b) => (
            <li key={b.slice(0, 64)}>{b}</li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-[var(--dash-muted)]">Load dashboard metrics to generate a brief.</p>
      )}
    </DashboardPanel>
  )
}
