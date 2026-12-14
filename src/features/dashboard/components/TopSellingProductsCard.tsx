import { Link } from 'react-router-dom'
import { formatBDT } from '@/lib/format'
import { AppImage } from '@/components/common/AppImage'
import { DashboardPanel } from './DashboardPanel'

interface TopSellingProductsCardProps {
  products: {
    rank: number
    productId: string
    name: string
    sku?: string
    qty: number
    revenue: number
    image: string
  }[]
  loading?: boolean
  error?: boolean
  onRetry?: () => void
  filterSuffix?: string
}

export function TopSellingProductsCard({
  products,
  loading,
  error,
  onRetry,
  filterSuffix = '',
}: TopSellingProductsCardProps) {
  return (
    <DashboardPanel
      title="Top Selling Products"
      scope="By units in period"
      action={{ label: 'View all', to: `/reports/sales${filterSuffix}` }}
      loading={loading}
      error={error}
      onRetry={onRetry}
    >
      <ul className="space-y-3">
        {products.map((p) => (
          <li key={p.productId || `${p.rank}-${p.name}`}>
            <Link
              to={p.productId ? `/products/${p.productId}` : '/products'}
              className="flex items-center gap-3 rounded-[var(--dash-radius-control)] transition hover:bg-[var(--dash-canvas)]"
            >
              <span className="w-4 text-xs font-semibold text-[var(--dash-muted)]">{p.rank}</span>
              <AppImage
                src={p.image || undefined}
                alt={p.name}
                className="h-10 w-10 shrink-0 rounded-lg bg-slate-100"
                aspectRatio="square"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-[var(--dash-text)]">{p.name}</p>
                <p className="text-[11px] text-[var(--dash-muted)]">
                  {p.sku ? `SKU ${p.sku} · ` : ''}
                  {p.qty} sold
                </p>
              </div>
              <p className="shrink-0 text-sm font-semibold">{formatBDT(p.revenue)}</p>
            </Link>
          </li>
        ))}
        {products.length === 0 ? (
          <p className="text-sm text-[var(--dash-muted)]">No sales data yet.</p>
        ) : null}
      </ul>
    </DashboardPanel>
  )
}
