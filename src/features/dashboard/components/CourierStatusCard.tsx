import { Link } from 'react-router-dom'
import {
  CheckCircle2,
  Clock,
  Package,
  RotateCcw,
  Truck,
  Warehouse,
  Banknote,
  CircleAlert,
} from 'lucide-react'
import { formatBDT } from '@/lib/format'
import { cn } from '@/lib/utils'
import { DashboardPanel } from './DashboardPanel'

export type CourierOverviewStatuses = {
  pending: number
  readyToShip: number
  courierBooked: number
  inTransit: number
  deliveredToday: number
  returnedToday: number
  failed?: number
  codPending?: number | null
  codReceived?: number | null
  courierCharges?: number | null
  parcelsSent?: number
}

interface CourierStatusCardProps {
  statuses: CourierOverviewStatuses
  loading?: boolean
  error?: boolean
  onRetry?: () => void
}

const COUNT_ROWS = [
  { key: 'parcelsSent', label: 'Parcels Sent', icon: Truck, tone: 'teal', to: '/couriers/parcels', fallbackKey: undefined },
  { key: 'courierBooked', label: 'Booked (not dispatched)', icon: Warehouse, tone: 'slate', to: '/couriers/parcels' },
  { key: 'inTransit', label: 'In Transit', icon: Truck, tone: 'blue', to: '/couriers/tracking' },
  { key: 'deliveredToday', label: 'Delivered (period)', icon: CheckCircle2, tone: 'green', to: '/couriers/tracking' },
  { key: 'returnedToday', label: 'Returned', icon: RotateCcw, tone: 'rose', to: '/couriers/returns' },
  { key: 'failed', label: 'Failed', icon: CircleAlert, tone: 'amber', to: '/couriers/tracking' },
  { key: 'pending', label: 'Pending online orders', icon: Clock, tone: 'amber', to: '/sales/online-orders' },
  { key: 'readyToShip', label: 'Ready to Ship', icon: Package, tone: 'blue', to: '/couriers/parcels' },
] as const

const tones = {
  amber: 'bg-amber-50 text-amber-700',
  blue: 'bg-sky-50 text-sky-700',
  slate: 'bg-slate-50 text-slate-700',
  green: 'bg-emerald-50 text-emerald-700',
  rose: 'bg-rose-50 text-rose-700',
  teal: 'bg-teal-50 text-teal-700',
}

export function CourierStatusCard({ statuses, loading, error, onRetry }: CourierStatusCardProps) {
  return (
    <DashboardPanel
      title="Courier Overview"
      scope="Dispatch ≠ booking · COD from settlements"
      action={{ label: 'View all', to: '/couriers/tracking' }}
      loading={loading}
      error={error}
      onRetry={onRetry}
    >
      <ul className="space-y-2">
        {COUNT_ROWS.map(({ key, label, icon: Icon, tone, to }) => {
          const raw = statuses[key as keyof CourierOverviewStatuses]
          const value = typeof raw === 'number' ? raw : key === 'parcelsSent' ? (statuses.parcelsSent ?? 0) : 0
          // readyToShip has no verified packing pipeline — show unavailable when always zero source
          const unavailable = key === 'readyToShip'
          return (
            <li key={key}>
              <Link
                to={to}
                className="flex items-center justify-between rounded-[var(--dash-radius-control)] px-2 py-2 transition hover:bg-[var(--dash-canvas)]"
              >
                <span className="flex items-center gap-2.5 text-sm text-[var(--dash-text)]">
                  <span className={cn('inline-flex rounded-lg p-1.5', tones[tone])}>
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  {label}
                </span>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold">
                  {unavailable ? 'N/A' : value}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>

      <div className="mt-3 grid grid-cols-1 gap-2 border-t border-[var(--dash-border)] pt-3">
        <div className="flex items-center justify-between text-sm">
          <span className="inline-flex items-center gap-2 text-[var(--dash-muted)]">
            <Banknote className="h-3.5 w-3.5" />
            COD pending (open parcels)
          </span>
          <span className="font-semibold tabular-nums">
            {statuses.codPending == null ? 'Unavailable' : formatBDT(statuses.codPending)}
          </span>
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="inline-flex items-center gap-2 text-[var(--dash-muted)]">
            <Banknote className="h-3.5 w-3.5" />
            COD received (period settlements)
          </span>
          <span className="font-semibold tabular-nums">
            {statuses.codReceived == null ? 'Unavailable' : formatBDT(statuses.codReceived)}
          </span>
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="text-[var(--dash-muted)]">Courier charges (period)</span>
          <span className="font-semibold tabular-nums">
            {statuses.courierCharges == null ? 'Unavailable' : formatBDT(statuses.courierCharges)}
          </span>
        </div>
      </div>
    </DashboardPanel>
  )
}
