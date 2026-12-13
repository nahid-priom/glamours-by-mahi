import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { formatBDT, formatNumber } from '@/lib/format'
import { displayPartyName } from '@/lib/party-ledger'
import { CustomerRatingStars } from '@/features/customer-rating'
import type { CustomerDirectoryCard } from '../repositories/customers.repository'
import { customerInitials, formatActivityDate } from '../utils/customer-display'

type Props = {
  customer: CustomerDirectoryCard
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="text-sm font-medium tabular-nums text-foreground">{value}</p>
    </div>
  )
}

export function CustomerCard({ customer }: Props) {
  const displayName = displayPartyName(customer.name, 'customer')
  const locationHint =
    [customer.phone, customer.district || customer.address].filter(Boolean).join(' · ') || '—'
  const due = Number(customer.current_due)
  const ratingStatus =
    customer.rating_status === 'provisional' || customer.rating_status === 'rated'
      ? customer.rating_status
      : 'unrated'

  return (
    <article className="flex h-full flex-col rounded-xl border border-border bg-white p-4 shadow-sm transition-shadow hover:shadow-md">
      <div className="flex items-start gap-3">
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#FFF1F2] text-sm font-semibold text-[#E11D48]"
          aria-hidden
        >
          {customerInitials(displayName)}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold text-foreground">{displayName}</h3>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{locationHint}</p>
        </div>
        <Badge
          variant={
            customer.status === 'active'
              ? 'success'
              : customer.status === 'blocked'
                ? 'danger'
                : 'default'
          }
        >
          {customer.status}
        </Badge>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-3 sm:grid-cols-3">
        <Metric label="Current due" value={due > 0 ? formatBDT(due) : '—'} />
        <Metric label="Collected" value={formatBDT(customer.total_paid)} />
        <Metric label="Orders" value={formatNumber(customer.order_count)} />
        <div>
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Rating</p>
          <div className="mt-0.5">
            <CustomerRatingStars score={customer.rating} status={ratingStatus} />
          </div>
        </div>
        <Metric label="Last activity" value={formatActivityDate(customer.last_activity_at)} />
      </div>

      <Link
        to={`/customers/${customer.id}?tab=ledger`}
        className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-[#E11D48] hover:underline"
      >
        View customer
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </article>
  )
}
