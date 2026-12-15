import { Link } from 'react-router-dom'
import { formatBDT } from '@/lib/format'
import { AppImage } from '@/components/common/AppImage'
import { DashboardPanel } from './DashboardPanel'

type Row = {
  productId: string
  name: string
  stock: number
  qty: number
  revenue: number
  image: string
  lastSaleAt?: string | null
  daysWithoutSale?: number | null
}

type Props = {
  products: Row[]
  loading?: boolean
  error?: boolean
  onRetry?: () => void
  filterSuffix?: string
}

export function SlowMovingProductsCard({
  products,
  loading,
  error,
  onRetry,
  filterSuffix = '',
}: Props) {
  return (
    <DashboardPanel
      title="Slow-moving Products"
      scope="On-hand stock · excludes new SKUs (<14d)"
      action={{ label: 'Reports', to: `/reports/sales${filterSuffix}` }}
      loading={loading}
      error={error}
      onRetry={onRetry}
    >
      <ul className="space-y-3">
        {products.map((p) => (
          <li key={p.productId}>
            <Link
              to={`/products/${p.productId}`}
              className="flex items-center gap-3 rounded-[var(--dash-radius-control)] transition hover:bg-[var(--dash-canvas)]"
            >
              <AppImage
                src={p.image || undefined}
                alt={p.name}
                className="h-10 w-10 shrink-0 rounded-lg bg-slate-100"
                aspectRatio="square"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-[var(--dash-text)]">{p.name}</p>
                <p className="text-[11px] text-[var(--dash-muted)]">
                  Stock {p.stock} · Sold {p.qty}
                  {p.daysWithoutSale != null
                    ? ` · ${p.daysWithoutSale}d since sale`
                    : p.lastSaleAt
                      ? ''
                      : ' · no sales yet'}
                </p>
              </div>
              <p className="shrink-0 text-sm font-semibold text-[var(--dash-text)]">{formatBDT(p.revenue)}</p>
            </Link>
          </li>
        ))}
        {products.length === 0 ? (
          <p className="text-sm text-[var(--dash-muted)]">No slow-moving items in range.</p>
        ) : null}
      </ul>
    </DashboardPanel>
  )
}
