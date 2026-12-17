import { Badge } from '@/components/ui/badge'

type Variant = 'success' | 'warning' | 'danger' | 'info' | 'purple' | 'default'

/** Shared status → colour mapping so every admin table shows statuses the same way (Sales style). */
const STATUS_VARIANTS: Record<string, Variant> = {
  // done / good
  completed: 'success',
  paid: 'success',
  overpaid: 'success',
  settled: 'success',
  approved: 'success',
  active: 'success',
  delivered: 'success',
  present: 'success',
  received: 'success',
  posted: 'success',
  // in progress / attention
  pending: 'warning',
  partial: 'warning',
  partially_settled: 'warning',
  partially_paid: 'warning',
  processing: 'warning',
  in_transit: 'info',
  shipped: 'info',
  submitted: 'info',
  late: 'warning',
  on_leave: 'info',
  // problem / money owed
  unpaid: 'danger',
  due: 'danger',
  overdue: 'danger',
  rejected: 'danger',
  failed: 'danger',
  absent: 'danger',
  returned: 'purple',
  refunded: 'purple',
  // closed / inactive
  voided: 'default',
  cancelled: 'default',
  draft: 'default',
  inactive: 'default',
  archived: 'default',
}

export function formatStatusLabel(status: string) {
  const s = status.replace(/_/g, ' ').trim()
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function RecordStatusBadge({
  status,
  label,
  className,
}: {
  status: string | null | undefined
  /** Override the displayed text (defaults to a humanised status). */
  label?: string
  className?: string
}) {
  if (!status) return <span className="text-text-muted">—</span>
  const key = status.toLowerCase()
  return (
    <Badge variant={STATUS_VARIANTS[key] ?? 'default'} className={className}>
      {label ?? formatStatusLabel(status)}
    </Badge>
  )
}
