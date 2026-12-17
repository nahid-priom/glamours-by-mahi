import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { RecordStatusBadge } from '@/components/common/RecordStatusBadge'
import { useMemo } from 'react'
import { Navigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/auth-session'
import {
  getInventoryBranchSummary,
  getInventoryValuationSummary,
} from '@/features/inventory/repositories/inventory-valuation.repository'
import { formatBDT } from '@/lib/format'
import { reportQueryKey } from '../reports.filters'
import { ReportShell, useReportRange } from '../components/ReportShell'
import { ReportKPIGrid } from '../components/ReportKPIGrid'
import { reportsRepository } from '../repositories/reports.repository'

export function SalesReturnsReportPage() {
  const { range, setRange, filters, setFilters, applyPreset, clearFilters, activeCount } =
    useReportRange()
  const queryFilters = {
    ...range,
    branchId: filters.branchId,
    status: filters.status,
    search: filters.search,
  }
  const { data = [], isLoading, error } = useQuery({
    queryKey: reportQueryKey('returns', queryFilters),
    queryFn: () => reportsRepository.salesReturnsReport(queryFilters),
  })

  const kpis = useMemo(() => {
    let value = 0
    let qty = 0
    for (const r of data) {
      value += Number(r.total ?? 0)
      const items = (r.sale_return_items ?? []) as unknown as Array<{ qty: number }>
      qty += items.reduce((s, i) => s + Number(i.qty ?? 0), 0)
    }
    return { count: data.length, value, qty }
  }, [data])

  return (
    <ReportShell
      title="Sales Returns & Exchanges"
      subtitle="Posted approved/completed sale returns only — not courier return requests. Line items show variant disposition when available."
      range={range}
      onRangeChange={setRange}
      search={filters.search ?? ''}
      onSearchChange={(v) => setFilters({ search: v || null })}
      searchPlaceholder="Return #, invoice, customer…"
      branchId={filters.branchId}
      onBranchChange={(v) => setFilters({ branchId: v })}
      status={filters.status}
      onStatusChange={(v) => setFilters({ status: v })}
      statusOptions={[
        { value: 'approved', label: 'Approved' },
        { value: 'completed', label: 'Completed' },
      ]}
      onApplyPreset={applyPreset}
      onClearFilters={clearFilters}
      activeFilterCount={activeCount}
      filtersForMobile={filters}
      onExport={() =>
        reportsRepository.exportReportCsv(
          `returns-${range.from}-${range.to}.csv`,
          ['Return #', 'Invoice', 'Customer', 'Status', 'Total', 'Reason', 'Created'],
          data.map((r) => {
            const sale = r.sales as unknown as {
              invoice_no?: string
              customers?: { name?: string } | null
            } | null
            return [
              r.return_no,
              sale?.invoice_no || '',
              sale?.customers?.name || '',
              r.status,
              Number(r.total),
              r.reason || '',
              r.created_at || '',
            ]
          }),
        )
      }
    >
      <ReportKPIGrid
        items={[
          {
            id: 'count',
            label: 'Return transactions',
            value: String(kpis.count),
            hint: 'Approved / completed (or status filter)',
          },
          {
            id: 'qty',
            label: 'Returned quantity',
            value: String(kpis.qty),
          },
          {
            id: 'value',
            label: 'Return value',
            value: formatBDT(kpis.value),
            hint: 'Document return totals',
          },
        ]}
        loading={isLoading}
      />
      {error ? <p className="text-sm text-[#E11D48]">Failed to load returns.</p> : null}
      <div className="overflow-x-auto rounded-2xl border border-border bg-white">
        <Table className="min-w-[720px]">
          <TableHeader>
            <TableRow>
              <TableHead className="text-left">Return</TableHead>
              <TableHead className="text-left">Invoice</TableHead>
              <TableHead className="text-left">Customer</TableHead>
              <TableHead className="text-left">Lines</TableHead>
              <TableHead className="text-left">Status</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead className="text-left">Date</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((r) => {
              const sale = r.sales as unknown as {
                invoice_no?: string
                customers?: { name?: string } | null
              } | null
              const items = (r.sale_return_items ?? []) as unknown as Array<{
                qty: number
                condition: string
                product_variants?: { sku?: string; name?: string | null; products?: { name?: string } | null } | null
              }>
              const lineSummary = items
                .slice(0, 2)
                .map((i) => {
                  const name =
                    i.product_variants?.products?.name ||
                    i.product_variants?.name ||
                    i.product_variants?.sku ||
                    'Item'
                  return `${name} ×${i.qty} (${i.condition})`
                })
                .join('; ')
              return (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.return_no}</TableCell>
                  <TableCell>{sale?.invoice_no || '—'}</TableCell>
                  <TableCell>{sale?.customers?.name || '—'}</TableCell>
                  <TableCell className="text-xs text-[#6B7280]">
                    {lineSummary || '—'}
                    {items.length > 2 ? ` +${items.length - 2}` : ''}
                  </TableCell>
                  <TableCell>
                          <RecordStatusBadge status={r.status} />
                        </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatBDT(Number(r.total))}
                  </TableCell>
                  <TableCell>
                    {r.created_at ? new Date(r.created_at).toLocaleDateString() : '—'}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
    </ReportShell>
  )
}

export function ChannelsReportPage() {
  const { range, setRange, filters, setFilters, applyPreset, clearFilters, activeCount } =
    useReportRange()
  const { activeBranchId } = useAuth()
  const queryFilters = {
    ...range,
    branchId: filters.branchId || activeBranchId || null,
  }
  const { data = [], isLoading, error } = useQuery({
    queryKey: reportQueryKey('channels', queryFilters),
    queryFn: () => reportsRepository.channelPerformanceReport(queryFilters),
  })

  return (
    <ReportShell
      title="Sales Channel Performance"
      subtitle="Attributed by sales.order_source only (authoritative). Free-text channel is not used for totals."
      range={range}
      onRangeChange={setRange}
      branchId={filters.branchId}
      onBranchChange={(v) => setFilters({ branchId: v })}
      onApplyPreset={applyPreset}
      onClearFilters={clearFilters}
      activeFilterCount={activeCount}
      filtersForMobile={filters}
      onExport={() =>
        reportsRepository.exportReportCsv(
          `channels-${range.from}-${range.to}.csv`,
          ['Channel', 'Orders', 'Revenue', 'Due', 'AOV'],
          data.map((r) => [r.channel, r.orders, r.revenue, r.due, r.avgOrderValue]),
        )
      }
    >
      {isLoading ? <p className="text-sm text-[#6B7280]">Loading…</p> : null}
      {error ? <p className="text-sm text-[#E11D48]">Failed to load channels.</p> : null}
      <div className="overflow-x-auto rounded-2xl border border-border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-left">Channel</TableHead>
              <TableHead className="text-right">Orders</TableHead>
              <TableHead className="text-right">Revenue</TableHead>
              <TableHead className="text-right">Due</TableHead>
              <TableHead className="text-right">AOV</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((r) => (
              <TableRow key={r.channel}>
                <TableCell className="capitalize">{r.channel.replace(/_/g, ' ')}</TableCell>
                <TableCell className="text-right tabular-nums">{r.orders}</TableCell>
                <TableCell className="text-right tabular-nums">{formatBDT(r.revenue)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatBDT(r.due)}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatBDT(r.avgOrderValue)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </ReportShell>
  )
}

export function InventoryValuationReportPage() {
  const { can, activeBranchId } = useAuth()
  const allowed = can(['inventory.valuation', 'products.manage_prices', 'accounts.read'])

  const summary = useQuery({
    queryKey: ['reports', 'inventory-valuation', activeBranchId],
    enabled: allowed,
    queryFn: () =>
      getInventoryValuationSummary({ branchId: activeBranchId ?? undefined }),
  })

  const branches = useQuery({
    queryKey: ['reports', 'inventory-valuation-branches'],
    enabled: allowed,
    queryFn: () => getInventoryBranchSummary(false),
  })

  if (!allowed) {
    return (
      <div className="mx-auto max-w-3xl rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
        Inventory valuation requires inventory valuation, price management, or accounts read
        permission.
      </div>
    )
  }

  const cost = summary.data?.total_stock_purchase_cost
  const sell = summary.data?.total_stock_value

  return (
    <ReportShell
      title="Inventory Valuation"
      subtitle="Authoritative as-of valuation. WAC / purchase cost is the financial stock value; sell value is catalog × qty."
      showRange={false}
      onExport={() =>
        reportsRepository.exportReportCsv(
          `inventory-valuation.csv`,
          ['Branch', 'Variants', 'Qty', 'WAC cost', 'Sell value'],
          (branches.data ?? []).map((b) => [
            b.branch_name,
            b.total_variants,
            b.total_stock_quantity,
            b.total_stock_purchase_cost ?? '',
            b.total_stock_value,
          ]),
        )
      }
    >
      <ReportKPIGrid
        loading={summary.isLoading}
        items={[
          {
            id: 'wac',
            label: 'WAC / purchase cost',
            value: cost == null ? 'Restricted' : formatBDT(Number(cost)),
            hint: 'As-of inventory cost authority',
            error: summary.isError ? 'Valuation failed' : null,
          },
          {
            id: 'sell',
            label: 'Sell value',
            value: formatBDT(Number(sell ?? 0)),
            hint: 'Catalog sell × qty (not GL WAC)',
          },
          {
            id: 'qty',
            label: 'Total quantity',
            value: String(summary.data?.total_stock_quantity ?? 0),
            hint: 'On-hand units',
          },
          {
            id: 'variants',
            label: 'Variants in stock',
            value: String(summary.data?.total_variants ?? 0),
          },
        ]}
      />
      {branches.isError ? (
        <p className="text-sm text-[#E11D48]">Could not load branch valuation.</p>
      ) : null}
      <div className="overflow-x-auto rounded-2xl border border-border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-left">Branch</TableHead>
              <TableHead className="text-right">Variants</TableHead>
              <TableHead className="text-right">Qty</TableHead>
              <TableHead className="text-right">WAC cost</TableHead>
              <TableHead className="text-right">Sell value</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(branches.data ?? []).map((b) => (
              <TableRow key={b.branch_id}>
                <TableCell>{b.branch_name}</TableCell>
                <TableCell className="text-right tabular-nums">{b.total_variants}</TableCell>
                <TableCell className="text-right tabular-nums">{b.total_stock_quantity}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {b.total_stock_purchase_cost == null
                    ? '—'
                    : formatBDT(b.total_stock_purchase_cost)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatBDT(b.total_stock_value)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </ReportShell>
  )
}

export function CodSettlementReportPage() {
  const { range, setRange, filters, setFilters, applyPreset, clearFilters, activeCount } =
    useReportRange()
  const queryFilters = { ...range, status: filters.status }
  const { data = [], isLoading, error } = useQuery({
    queryKey: reportQueryKey('cod-settlement', queryFilters),
    queryFn: () => reportsRepository.codSettlementReport(queryFilters),
  })

  const kpis = useMemo(() => {
    const expected = data.reduce((s, r) => s + Number(r.cod_amount ?? 0), 0)
    const charges = data.reduce((s, r) => s + Number(r.courier_charge ?? 0), 0)
    const settlement = data.reduce((s, r) => s + Number(r.settlement_amount ?? 0), 0)
    const settled = data
      .filter((r) => r.status === 'settled')
      .reduce((s, r) => s + Number(r.settlement_amount ?? 0), 0)
    const pending = data.filter((r) => r.status === 'pending').length
    const pendingCod = data
      .filter((r) => r.status === 'pending')
      .reduce((s, r) => s + Number(r.cod_amount ?? 0), 0)
    return { expected, charges, settlement, settled, pending, pendingCod }
  }, [data])

  return (
    <ReportShell
      title="COD Settlement"
      subtitle="Courier settlement documents — delivered parcels are not automatically settled."
      range={range}
      onRangeChange={setRange}
      status={filters.status}
      onStatusChange={(v) => setFilters({ status: v })}
      statusOptions={[
        { value: 'pending', label: 'Pending' },
        { value: 'settled', label: 'Settled' },
        { value: 'cancelled', label: 'Cancelled' },
      ]}
      onApplyPreset={applyPreset}
      onClearFilters={clearFilters}
      activeFilterCount={activeCount}
      filtersForMobile={filters}
      onExport={() =>
        reportsRepository.exportReportCsv(
          `cod-settlement-${range.from}-${range.to}.csv`,
          ['Courier', 'Tracking', 'COD', 'Charge', 'Settlement', 'Status', 'Date'],
          data.map((r) => {
            const company = r.courier_companies as unknown as { name?: string } | null
            const parcel = r.courier_parcels as unknown as { tracking_no?: string } | null
            return [
              company?.name || '',
              parcel?.tracking_no || '',
              Number(r.cod_amount),
              Number(r.courier_charge),
              Number(r.settlement_amount),
              r.status,
              r.settlement_date || r.created_at || '',
            ]
          }),
        )
      }
    >
      <ReportKPIGrid
        loading={isLoading}
        items={[
          { id: 'expected', label: 'Expected COD', value: formatBDT(kpis.expected) },
          { id: 'charges', label: 'Courier charges', value: formatBDT(kpis.charges) },
          { id: 'settled', label: 'Settled amount', value: formatBDT(kpis.settled) },
          {
            id: 'pending',
            label: 'Outstanding settlement',
            value: formatBDT(kpis.pendingCod),
            hint: `${kpis.pending} pending docs`,
          },
        ]}
      />
      {error ? <p className="text-sm text-[#E11D48]">Failed to load settlements.</p> : null}
      <div className="overflow-x-auto rounded-2xl border border-border bg-white">
        <Table className="min-w-[720px]">
          <TableHeader>
            <TableRow>
              <TableHead className="text-left">Courier</TableHead>
              <TableHead className="text-left">Tracking</TableHead>
              <TableHead className="text-right">COD</TableHead>
              <TableHead className="text-right">Charge</TableHead>
              <TableHead className="text-right">Settlement</TableHead>
              <TableHead className="text-left">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((r) => {
              const company = r.courier_companies as unknown as { name?: string } | null
              const parcel = r.courier_parcels as unknown as { tracking_no?: string } | null
              return (
                <TableRow key={r.id}>
                  <TableCell>{company?.name || '—'}</TableCell>
                  <TableCell>{parcel?.tracking_no || '—'}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatBDT(Number(r.cod_amount))}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatBDT(Number(r.courier_charge))}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatBDT(Number(r.settlement_amount))}
                  </TableCell>
                  <TableCell>
                          <RecordStatusBadge status={r.status} />
                        </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
    </ReportShell>
  )
}

/** Alias → product performance in variant aggregation mode. */
export function VariantPerformanceReportPage() {
  return <Navigate to="/reports/product-performance?level=variant" replace />
}
