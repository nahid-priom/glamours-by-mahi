import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { ORDER_STATUSES } from '@/lib/constants'
import { formatBDT, formatDateShort } from '@/lib/format'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Input } from '@/components/ui/input'
import { useAccount } from './account.context'
import { getMyOrders, mapUiStatus } from './account.service'
import { Skeleton } from '@/components/ui/skeleton'
import type { AccountOrderFilters } from './account.types'

export function AccountOrdersPage() {
  const { session } = useAccount()

  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<AccountOrderFilters['status']>('all')

  const filters = useMemo(() => ({ search, status }), [search, status])

  const { data: orders = [], isLoading, isError, error } = useQuery({
    queryKey: ['account', 'orders', session?.authUserId, filters],
    queryFn: () => getMyOrders(filters),
    enabled: Boolean(session?.authUserId),
  })

  return (
    <div className="space-y-5">
      <div className="rounded-3xl border border-[#22171C]/8 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="font-serif text-2xl text-[#22171C]">My Orders</h2>
        <p className="mt-1 text-sm text-[#6B7280]">Orders owned by your website account</p>
        {!session?.historicalOrdersVisible && (
          <p className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Historical ERP orders are hidden until ownership verification is available.
          </p>
        )}

        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice or product…"
              className="rounded-full pl-10"
            />
          </div>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as AccountOrderFilters['status'])}
            className="rounded-full border border-[#22171C]/10 bg-[#FFF9FB] px-4 py-2 text-sm outline-none"
          >
            <option value="all">All Status</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-3xl" />
          ))}
        </div>
      ) : isError ? (
        <div className="rounded-3xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-900">
          {(error as Error)?.message || 'Could not load orders'}
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-3xl border border-[#22171C]/8 bg-white p-8 text-center text-sm text-[#6B7280]">
          No orders yet for this website account.
        </div>
      ) : (
        <ul className="space-y-3">
          {orders.map((order) => {
            const uiStatus = mapUiStatus(order)
            return (
              <li
                key={order.id}
                className="rounded-3xl border border-[#22171C]/8 bg-white p-4 shadow-sm sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-sm font-semibold text-[#22171C]">{order.invoiceNo}</p>
                    <p className="mt-1 text-xs text-[#6B7280]">{formatDateShort(order.createdAt)}</p>
                  </div>
                  <StatusBadge status={uiStatus} />
                </div>

                <div className="mt-4 space-y-2">
                  {order.items.length === 0 ? (
                    <p className="text-sm text-[#6B7280]">Online order</p>
                  ) : (
                    order.items.map((item) => (
                      <div key={item.saleItemId || item.variantId} className="flex justify-between gap-3 text-sm">
                        <span className="text-[#22171C]">
                          {item.productName} × {item.qty}
                        </span>
                        <span className="font-medium">{formatBDT(item.lineTotal)}</span>
                      </div>
                    ))
                  )}
                </div>

                <div className="mt-4 grid gap-2 border-t border-[#22171C]/6 pt-3 text-xs text-[#6B7280] sm:grid-cols-2">
                  <p>Payment: {order.paymentStatus ?? '—'}</p>
                  <p>Delivery: {order.fulfilmentStatus ?? '—'}</p>
                  <p>Shipping: {formatBDT(order.shipping)}</p>
                  {order.discount > 0 && <p>Discount: {formatBDT(order.discount)}</p>}
                  <p className="sm:col-span-2">
                    Address: {order.deliveryAddress || '—'}
                    {order.deliveryDistrict ? `, ${order.deliveryDistrict}` : ''}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-base font-semibold text-[#22171C]">{formatBDT(order.grandTotal)}</p>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
