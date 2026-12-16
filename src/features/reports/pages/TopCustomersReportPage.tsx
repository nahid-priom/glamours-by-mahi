import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { CustomerRatingStars, listTopCustomers } from '@/features/customer-rating'
import { formatBDT } from '@/lib/format'
import { ReportShell, useReportRange } from '../components/ReportShell'
import { reportsRepository } from '../repositories/reports.repository'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type SortKey = 'rating' | 'spent' | 'orders' | 'recent'

export function TopCustomersReportPage() {
  const { range, setRange } = useReportRange()
  const [sort, setSort] = useState<SortKey>('spent')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const pageSize = 25

  const { data = [], isLoading, error } = useQuery({
    queryKey: ['report-top-customers', sort, search, page, range.from, range.to],
    queryFn: () =>
      listTopCustomers({
        limit: pageSize,
        offset: page * pageSize,
        sort,
        search: search.trim() || undefined,
        from: range.from,
        to: range.to,
      }),
  })

  return (
    <ReportShell
      title="Top customers"
      subtitle="Period ranking by spend/orders; rating is lifetime auto-score."
      range={range}
      onRangeChange={(r) => {
        setRange(r)
        setPage(0)
      }}
      showRange
      onExport={() =>
        reportsRepository.exportReportCsv(
          `top-customers-${range.from}_${range.to}-${sort}.csv`,
          [
            'Rank',
            'Name',
            'Phone',
            'Rating status',
            'Rating',
            'Orders',
            'Net sales',
            'Returns',
            'Due',
            'Advance',
            'Last purchase',
          ],
          data.map((r) => [
            r.rank ?? '',
            r.name,
            r.phone,
            r.rating_status,
            r.rating ?? '',
            r.completed_orders,
            r.total_spent,
            r.return_total,
            r.current_due,
            r.current_advance,
            r.last_purchase_at || '',
          ]),
        )
      }
    >
      <p className="mb-3 text-xs text-[#6B7280]">
        Ranking by <strong>{sort}</strong> for {range.from} → {range.to}. Cancelled/draft sales
        excluded. Unrated customers are not shown as 3.0 stars.
      </p>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Input
          className="max-w-xs"
          placeholder="Search name or phone…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setPage(0)
          }}
        />
        {(
          [
            ['spent', 'By spend'],
            ['orders', 'By orders'],
            ['rating', 'By rating'],
            ['recent', 'By recent'],
          ] as const
        ).map(([key, label]) => (
          <Button
            key={key}
            size="sm"
            variant={sort === key ? 'default' : 'outline'}
            onClick={() => {
              setSort(key)
              setPage(0)
            }}
          >
            {label}
          </Button>
        ))}
      </div>
      {isLoading ? <p className="text-sm text-[#6B7280]">Loading…</p> : null}
      {error ? <p className="text-sm text-[#E11D48]">Failed to load top customers.</p> : null}
      <div className="overflow-x-auto rounded-2xl border border-border bg-white">
        <Table className="min-w-[720px]">
          <TableHeader>
            <TableRow>
              <TableHead className="text-left">Rank</TableHead>
              <TableHead className="text-left">Customer</TableHead>
              <TableHead className="text-left">Rating</TableHead>
              <TableHead className="text-left">Orders</TableHead>
              <TableHead className="text-left">Net sales</TableHead>
              <TableHead className="text-left">Returns</TableHead>
              <TableHead className="text-left">Due / Advance</TableHead>
              <TableHead className="text-left">Last purchase</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((r, i) => (
              <TableRow key={r.id}>
                <TableCell className="text-[#6B7280]">{r.rank ?? page * pageSize + i + 1}</TableCell>
                <TableCell>
                  <Link to={`/customers/${r.id}`} className="font-medium text-[#E11D48] hover:underline">
                    {r.name}
                  </Link>
                  <p className="text-xs text-[#6B7280]">{r.phone}</p>
                </TableCell>
                <TableCell>
                  <CustomerRatingStars score={r.rating} status={r.rating_status} />
                </TableCell>
                <TableCell>{r.completed_orders}</TableCell>
                <TableCell>{formatBDT(r.total_spent)}</TableCell>
                <TableCell>
                  {r.return_total > 0 ? formatBDT(r.return_total) : '—'}
                </TableCell>
                <TableCell>
                  {r.current_due > 0
                    ? `Due ${formatBDT(r.current_due)}`
                    : r.current_advance > 0
                      ? `Adv ${formatBDT(r.current_advance)}`
                      : 'Settled'}
                </TableCell>
                <TableCell className="text-xs text-[#6B7280]">
                  {r.last_purchase_at ? new Date(r.last_purchase_at).toLocaleDateString() : '—'}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {!isLoading && data.length === 0 ? (
          <p className="p-6 text-center text-sm text-[#6B7280]">No customers found.</p>
        ) : null}
      </div>
      <div className="mt-3 flex justify-end gap-2">
        <Button size="sm" variant="outline" disabled={page <= 0} onClick={() => setPage((p) => p - 1)}>
          Prev
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={data.length < pageSize}
          onClick={() => setPage((p) => p + 1)}
        >
          Next
        </Button>
      </div>
    </ReportShell>
  )
}
