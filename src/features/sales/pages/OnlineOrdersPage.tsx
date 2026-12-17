import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Download } from 'lucide-react'
import { openSalePdf } from '@/features/print/print.service'
import { formatBDT } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { PermissionGate } from '@/components/permission-gate/PermissionGate'
import {
  useApproveOnlineOrder,
  useCancelOnlineOrder,
  useFulfilOnlineOrder,
  useOnlineOrders,
} from '../hooks/use-online-orders'

export function OnlineOrdersPage() {
  const [status, setStatus] = useState<string>('')
  const { data = [], isLoading, error, refetch } = useOnlineOrders(status || undefined)
  const fulfil = useFulfilOnlineOrder()
  const cancel = useCancelOnlineOrder()
  const approve = useApproveOnlineOrder()
  const { toast } = useToast()

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#111827]">Online Orders</h1>
          <p className="text-sm text-[#6B7280]">
            E-commerce and moderator orders. Approve staff orders before fulfilment.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            className="h-9 rounded-md border border-border bg-white px-2 text-sm"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All statuses</option>
            <option value="new">New</option>
            <option value="pending_approval">Pending approval</option>
            <option value="approved">Approved</option>
            <option value="confirmed">Confirmed</option>
            <option value="cancelled">Cancelled</option>
            <option value="draft">Draft</option>
            <option value="completed">Completed</option>
          </select>
          <Button variant="outline" onClick={() => void refetch()}>
            Refresh
          </Button>
        </div>
      </div>

      {error ? (
        <p className="text-sm text-destructive">{(error as Error).message}</p>
      ) : null}

      <div className="overflow-x-auto rounded-2xl border border-border bg-white">
        <Table className="min-w-full">
          <TableHeader>
            <TableRow>
              <TableHead>Invoice</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Source</TableHead>
              <TableHead>Total</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Expires</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell className="text-[#6B7280]" colSpan={7}>
                  Loading…
                </TableCell>
              </TableRow>
            ) : data.length === 0 ? (
              <TableRow>
                <TableCell className="text-[#6B7280]" colSpan={7}>
                  No online orders found.
                </TableCell>
              </TableRow>
            ) : (
              data.map((row) => {
                const pendingApproval = row.fulfilment_status === 'pending_approval'
                const canFulfil =
                  row.status === 'draft' &&
                  row.fulfilment_status !== 'cancelled' &&
                  !pendingApproval
                return (
                  <TableRow key={row.id}>
                    <TableCell>
                      <Link className="font-medium text-[#E11D48]" to={`/sales/${row.id}`}>
                        {row.invoice_no}
                      </Link>
                      <div className="text-xs text-[#9CA3AF]">{row.delivery_district}</div>
                    </TableCell>
                    <TableCell>
                      <div>{row.customer_name ?? '—'}</div>
                      <div className="text-xs text-[#6B7280]">{row.customer_phone}</div>
                    </TableCell>
                    <TableCell className="text-xs capitalize">
                      {row.order_source ?? row.channel ?? '—'}
                    </TableCell>
                    <TableCell>{formatBDT(Number(row.grand_total ?? 0))}</TableCell>
                    <TableCell>
                      <div>{row.fulfilment_status ?? row.status}</div>
                      <div className="text-xs text-[#9CA3AF]">{row.status}</div>
                    </TableCell>
                    <TableCell className="text-xs text-[#6B7280]">
                      {row.reservation_expires_at
                        ? new Date(row.reservation_expires_at).toLocaleString()
                        : '—'}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-2">
                        <PermissionGate permission={['sales.print', 'sales.read']}>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 w-8 p-0"
                            aria-label="Download invoice as PDF"
                            title="Download PDF"
                            onClick={() => openSalePdf(row.id)}
                          >
                            <Download className="h-4 w-4" />
                          </Button>
                        </PermissionGate>
                        {pendingApproval ? (
                          <PermissionGate permission="orders.approve">
                            <div className="flex flex-wrap gap-2">
                              <Button size="sm" variant="secondary" asChild>
                                <Link to={`/sales/online-orders/${row.id}/approve`}>
                                  Review & Approve
                                </Link>
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={approve.isPending}
                                onClick={() => {
                                  approve.mutate(row.id, {
                                    onSuccess: () => toast('Order approved', 'success'),
                                    onError: (e) => toast((e as Error).message, 'error'),
                                  })
                                }}
                              >
                                Quick approve
                              </Button>
                            </div>
                          </PermissionGate>
                        ) : null}
                        {canFulfil ? (
                          <>
                            <PermissionGate permission={['orders.fulfil', 'accounts.manage']}>
                              <Button
                                size="sm"
                                disabled={fulfil.isPending}
                                onClick={() => {
                                  fulfil.mutate(row.id, {
                                    onSuccess: () => toast('Order fulfilled', 'success'),
                                    onError: (e) => toast((e as Error).message, 'error'),
                                  })
                                }}
                              >
                                Fulfil
                              </Button>
                            </PermissionGate>
                            <PermissionGate permission={['orders.cancel', 'sales.update']}>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={cancel.isPending}
                                onClick={() => {
                                  cancel.mutate(
                                    { saleId: row.id },
                                    {
                                      onSuccess: () => toast('Order cancelled', 'success'),
                                      onError: (e) => toast((e as Error).message, 'error'),
                                    },
                                  )
                                }}
                              >
                                Cancel
                              </Button>
                            </PermissionGate>
                          </>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
