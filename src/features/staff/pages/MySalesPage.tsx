import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { formatBDT } from '@/lib/format'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { ResponsiveDataView, MobileEntityCard } from '@/components/data-view'
import { listStaffSales } from '../repositories/staff.repository'

export function MySalesPage({
  embedded = false,
  orderOnly = false,
}: { embedded?: boolean; orderOnly?: boolean } = {}) {
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState(params.get('q') ?? '')
  const page = Number(params.get('page') ?? '1') || 1
  const branchId = params.get('branch_id')
  const dateFrom = params.get('date_from')
  const dateTo = params.get('date_to')
  const status = params.get('status')

  const filters = useMemo(
    () => ({
      page,
      page_size: 20,
      search: search || null,
      branch_id: branchId,
      date_from: dateFrom,
      date_to: dateTo,
      status: status || null,
      order_only: orderOnly || undefined,
    }),
    [page, search, branchId, dateFrom, dateTo, status, orderOnly],
  )

  const { data, isLoading, error } = useQuery({
    queryKey: ['staff-my-sales', filters],
    queryFn: () => listStaffSales(filters),
  })

  const items = data?.items ?? []
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / 20))

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      {!embedded ? (
        <div>
          <h1 className="text-xl font-bold">My Sales</h1>
          <p className="text-sm text-[#6B7280]">আপনার নামে attributed Sale ও Order</p>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Input
          className="max-w-xs"
          placeholder="Invoice খুঁজুন…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            const next = new URLSearchParams(params)
            if (search) next.set('q', search)
            else next.delete('q')
            next.set('page', '1')
            setParams(next, { replace: true })
          }}
        >
          Search
        </Button>
      </div>

      <ResponsiveDataView
        items={items}
        getKey={(r) => r.id}
        isLoading={isLoading}
        error={error as Error | null}
        emptyTitle="কোনো Sale পাওয়া যায়নি"
        renderTable={(rows) => (
          <div className="overflow-x-auto rounded-2xl border border-border bg-white">
            <Table className="min-w-full">
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Commission</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Time</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <Link className="font-medium text-[#E11D48]" to={`/sales/${r.id}`}>
                        {r.invoice_no}
                      </Link>
                    </TableCell>
                    <TableCell>{r.customer_name ?? '—'}</TableCell>
                    <TableCell>{formatBDT(Number(r.grand_total))}</TableCell>
                    <TableCell>
                      {formatBDT(Number((r as { commission_amount?: number }).commission_amount ?? 0))}
                    </TableCell>
                    <TableCell>{r.fulfilment_status ?? r.status}</TableCell>
                    <TableCell className="text-xs text-[#6B7280]">
                      {new Date(r.created_at).toLocaleString()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        renderCard={(r) => (
          <MobileEntityCard
            title={r.invoice_no}
            subtitle={r.customer_name ?? 'Walk-in'}
            onClick={() => {
              window.location.href = `/sales/${r.id}`
            }}
            rows={[
              { label: 'Amount', value: formatBDT(Number(r.grand_total)) },
              { label: 'Due', value: formatBDT(Number(r.due_total)) },
              { label: 'Status', value: r.fulfilment_status ?? r.status },
              {
                label: 'Commission',
                value: formatBDT(Number((r as { commission_amount?: number }).commission_amount ?? 0)),
              },
            ]}
          />
        )}
      />

      <div className="flex items-center justify-between">
        <Button
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => {
            const next = new URLSearchParams(params)
            next.set('page', String(page - 1))
            setParams(next)
          }}
        >
          Previous
        </Button>
        <span className="text-xs text-[#6B7280]">
          Page {page} / {totalPages}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => {
            const next = new URLSearchParams(params)
            next.set('page', String(page + 1))
            setParams(next)
          }}
        >
          Next
        </Button>
      </div>
    </div>
  )
}
