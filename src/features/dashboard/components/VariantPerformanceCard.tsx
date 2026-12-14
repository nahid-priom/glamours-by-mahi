import { formatBDT } from '@/lib/format'
import { AppImage } from '@/components/common/AppImage'
import { DashboardPanel } from './DashboardPanel'

type Row = {
  variantId: string
  productId: string
  productName: string
  variantName: string
  qty: number
  revenue: number
  image: string
}

type Props = {
  rows: Row[]
  loading?: boolean
  error?: boolean
  onRetry?: () => void
  filterSuffix?: string
}

export function VariantPerformanceCard({
  rows,
  loading,
  error,
  onRetry,
  filterSuffix = '',
}: Props) {
  return (
    <DashboardPanel
      title="Color / Variant Performance"
      scope="Top variants by revenue"
      action={{ label: 'Products', to: `/products${filterSuffix}` }}
      loading={loading}
      error={error}
      onRetry={onRetry}
    >
      <ul className="space-y-3">
        {rows.map((r) => (
          <li key={r.variantId} className="flex items-center gap-3">
            <AppImage
              src={r.image || undefined}
              alt={r.variantName}
              className="h-10 w-10 shrink-0 rounded-lg bg-slate-100"
              aspectRatio="square"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-[var(--dash-text)]">{r.productName}</p>
              <p className="truncate text-[11px] text-[var(--dash-muted)]">
                {r.variantName} · {r.qty} sold
              </p>
            </div>
            <p className="shrink-0 text-sm font-semibold">{formatBDT(r.revenue)}</p>
          </li>
        ))}
        {rows.length === 0 ? (
          <p className="text-sm text-[var(--dash-muted)]">No variant sales in this period.</p>
        ) : null}
      </ul>
    </DashboardPanel>
  )
}
