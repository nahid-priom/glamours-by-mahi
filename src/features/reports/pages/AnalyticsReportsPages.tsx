import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { RecordStatusBadge } from '@/components/common/RecordStatusBadge'
import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/features/auth/auth-session'
import { SimpleProfitLossPage } from '@/features/accounting'
import { formatBDT } from '@/lib/format'
import { reportsRepository } from '../repositories/reports.repository'
import { reportQueryKey } from '../reports.filters'
import { ReportShell, useReportRange } from '../components/ReportShell'
import { ReportKPIGrid } from '../components/ReportKPIGrid'

/**
 * Canonical P&L — same authority as `/accounts/profit-loss` (`get_profit_loss_report`).
 */
export function ProfitReportPage() {
  return (
    <div className="space-y-2">
      <p className="mx-auto w-full max-w-6xl text-xs text-[#6B7280]">
        Reports P&amp;L uses the same canonical calculation as{' '}
        <Link className="underline" to="/accounts/profit-loss">
          Accounts → Profit &amp; Loss
        </Link>
        . Sales revenue is not cash received.
      </p>
      <SimpleProfitLossPage />
    </div>
  )
}

export function BranchReportPage() {
  const { range, setRange, filters, applyPreset, clearFilters, activeCount } = useReportRange()
  const queryFilters = { ...range, branchId: filters.branchId }
  const { data = [], isLoading, error } = useQuery({
    queryKey: reportQueryKey('branch', queryFilters),
    queryFn: () => reportsRepository.branchReport(queryFilters),
  })

  return (
    <ReportShell
      title="Branch Performance"
      subtitle="Sales volume by original branch attribution — not branch P&amp;L. Unassigned sales are included."
      range={range}
      onRangeChange={setRange}
      onApplyPreset={applyPreset}
      onClearFilters={clearFilters}
      activeFilterCount={activeCount}
      filtersForMobile={filters}
      onExport={() =>
        reportsRepository.exportReportCsv(
          `branch-${range.from}-${range.to}.csv`,
          ['Branch', 'Sales count', 'Gross sales', 'Discount', 'Due', 'Contribution %', 'ATV'],
          data.map((r) => [
            r.branchName,
            r.sales,
            r.total,
            r.discount,
            r.due,
            r.contributionPct.toFixed(1),
            r.avgTransaction,
          ]),
        )
      }
    >
      {isLoading ? <p className="text-sm text-[#6B7280]">Loading…</p> : null}
      {error ? <p className="text-sm text-[#E11D48]">Failed to load.</p> : null}
      <div className="overflow-x-auto rounded-2xl border border-border bg-white">
        <Table className="min-w-[640px]">
          <TableHeader>
            <TableRow>
              <TableHead className="text-left">Branch</TableHead>
              <TableHead className="text-right">Sales</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead className="text-right">Share</TableHead>
              <TableHead className="text-right">ATV</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((r) => (
              <TableRow key={r.branchId}>
                <TableCell>{r.branchName}</TableCell>
                <TableCell className="text-right tabular-nums">{r.sales}</TableCell>
                <TableCell className="text-right tabular-nums">{formatBDT(r.total)}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {r.contributionPct.toFixed(1)}%
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatBDT(r.avgTransaction)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </ReportShell>
  )
}

export function SalespersonReportPage() {
  const { range, setRange, filters, applyPreset, clearFilters, activeCount } = useReportRange()
  const queryFilters = { ...range, branchId: filters.branchId }
  const { data = [], isLoading, error } = useQuery({
    queryKey: reportQueryKey('salesperson', queryFilters),
    queryFn: () => reportsRepository.salespersonReport(queryFilters),
  })

  return (
    <ReportShell
      title="Salesperson Performance"
      subtitle="Attributed sales only — unassigned bucket included. Commissions remain under HR policy."
      range={range}
      onRangeChange={setRange}
      onApplyPreset={applyPreset}
      onClearFilters={clearFilters}
      activeFilterCount={activeCount}
      filtersForMobile={filters}
      onExport={() =>
        reportsRepository.exportReportCsv(
          `salesperson-${range.from}-${range.to}.csv`,
          ['Salesperson', 'Sales count', 'Gross sales', 'Due', 'ATV'],
          data.map((r) => [r.salespersonName, r.sales, r.total, r.due, r.avgTransaction]),
        )
      }
    >
      {isLoading ? <p className="text-sm text-[#6B7280]">Loading…</p> : null}
      {error ? <p className="text-sm text-[#E11D48]">Failed to load.</p> : null}
      <div className="overflow-x-auto rounded-2xl border border-border bg-white">
        <Table className="min-w-[560px]">
          <TableHeader>
            <TableRow>
              <TableHead className="text-left">Salesperson</TableHead>
              <TableHead className="text-right">Sales</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead className="text-right">ATV</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((r) => (
              <TableRow key={r.salespersonId}>
                <TableCell>{r.salespersonName}</TableCell>
                <TableCell className="text-right tabular-nums">{r.sales}</TableCell>
                <TableCell className="text-right tabular-nums">{formatBDT(r.total)}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatBDT(r.avgTransaction)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </ReportShell>
  )
}

export function ProductPerformanceReportPage() {
  const { range, setRange, filters, setFilters, applyPreset, clearFilters, activeCount } =
    useReportRange()
  const [params, setParams] = useSearchParams()
  const level = params.get('level') === 'product' ? 'product' : 'variant'
  const { can, activeBranchId } = useAuth()
  const showCost = can([
    'inventory.valuation',
    'products.manage_prices',
    'accounts.read',
    'profit_loss.read',
  ])

  const queryFilters = {
    ...range,
    branchId: filters.branchId || activeBranchId || null,
  }

  const { data = [], isLoading, error } = useQuery({
    queryKey: reportQueryKey('products', { ...queryFilters, level }),
    queryFn: () => reportsRepository.productPerformanceReport(queryFilters, level),
  })

  const totals = useMemo(() => {
    const revenue = data.reduce((s, r) => s + r.netRevenue, 0)
    const cogs = data.reduce((s, r) => s + r.netCogs, 0)
    const qty = data.reduce((s, r) => s + r.netQty, 0)
    const returnedQty = data.reduce((s, r) => s + r.returnedQty, 0)
    const grossProfit = revenue - cogs
    return {
      qty,
      returnedQty,
      revenue,
      cogs,
      grossProfit,
      marginPct: revenue > 0 ? (grossProfit / revenue) * 100 : 0,
    }
  }, [data])

  return (
    <ReportShell
      title="Product Performance"
      subtitle="Historical sale_items cost_price snapshots with posted-return netting. Margin is weighted (not average of row %). Variant name carries size/color when configured on the SKU."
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
          `products-${level}-${range.from}-${range.to}.csv`,
          showCost
            ? [
                'Label',
                'SKU',
                'Variant',
                'Sold',
                'Returned',
                'Net qty',
                'Net revenue',
                'Net COGS',
                'Gross profit',
                'Margin %',
              ]
            : ['Label', 'SKU', 'Variant', 'Sold', 'Returned', 'Net qty', 'Net revenue'],
          data.map((r) =>
            showCost
              ? [
                  r.label,
                  r.sku,
                  r.variantName,
                  r.qty,
                  r.returnedQty,
                  r.netQty,
                  r.netRevenue,
                  r.netCogs,
                  r.grossProfit,
                  r.marginPct.toFixed(1),
                ]
              : [r.label, r.sku, r.variantName, r.qty, r.returnedQty, r.netQty, r.netRevenue],
          ),
        )
      }
    >
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
            level === 'variant' ? 'border-primary bg-primary text-white' : 'border-border bg-white'
          }`}
          onClick={() => {
            const next = new URLSearchParams(params)
            next.set('level', 'variant')
            setParams(next, { replace: true })
          }}
        >
          By variant / SKU
        </button>
        <button
          type="button"
          className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
            level === 'product' ? 'border-primary bg-primary text-white' : 'border-border bg-white'
          }`}
          onClick={() => {
            const next = new URLSearchParams(params)
            next.set('level', 'product')
            setParams(next, { replace: true })
          }}
        >
          By product
        </button>
      </div>
      <ReportKPIGrid
        loading={isLoading}
        items={[
          { id: 'sold', label: 'Units sold', value: String(totals.qty) },
          { id: 'ret', label: 'Returned units', value: String(totals.returnedQty) },
          { id: 'netqty', label: 'Net sold qty', value: String(totals.qty - totals.returnedQty) },
          { id: 'rev', label: 'Net revenue', value: formatBDT(totals.revenue) },
          ...(showCost
            ? [
                { id: 'cogs', label: 'Net COGS', value: formatBDT(totals.cogs) },
                {
                  id: 'gp',
                  label: 'Gross profit / margin',
                  value: `${formatBDT(totals.grossProfit)} · ${totals.marginPct.toFixed(1)}%`,
                },
              ]
            : []),
        ]}
      />
      {error ? <p className="text-sm text-[#E11D48]">Failed to load.</p> : null}
      <div className="overflow-x-auto rounded-2xl border border-border bg-white">
        <Table className="min-w-[720px]">
          <TableHeader>
            <TableRow>
              <TableHead className="text-left">{level === 'product' ? 'Product' : 'Variant'}</TableHead>
              <TableHead className="text-left">SKU</TableHead>
              <TableHead className="text-right">Sold</TableHead>
              <TableHead className="text-right">Returned</TableHead>
              <TableHead className="text-right">Net qty</TableHead>
              <TableHead className="text-right">Revenue</TableHead>
              {showCost ? (
                <>
                  <TableHead className="text-right">COGS</TableHead>
                  <TableHead className="text-right">Gross</TableHead>
                  <TableHead className="text-right">Margin</TableHead>
                </>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((r) => (
              <TableRow key={r.variantId}>
                <TableCell>{r.label}</TableCell>
                <TableCell className="font-mono text-xs">{r.sku || '—'}</TableCell>
                <TableCell className="text-right tabular-nums">{r.qty}</TableCell>
                <TableCell className="text-right tabular-nums">{r.returnedQty}</TableCell>
                <TableCell className="text-right tabular-nums">{r.netQty}</TableCell>
                <TableCell className="text-right tabular-nums">{formatBDT(r.netRevenue)}</TableCell>
                {showCost ? (
                  <>
                    <TableCell className="text-right tabular-nums">{formatBDT(r.netCogs)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatBDT(r.grossProfit)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {r.marginPct.toFixed(1)}%
                    </TableCell>
                  </>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </ReportShell>
  )
}

export function CourierReturnsReportPage() {
  const { range, setRange, filters, setFilters, applyPreset, clearFilters, activeCount } =
    useReportRange()
  const queryFilters = { ...range, status: filters.status }
  const { data = [], isLoading, error } = useQuery({
    queryKey: reportQueryKey('courier-returns', queryFilters),
    queryFn: () => reportsRepository.courierReturnsReport(queryFilters),
  })

  return (
    <ReportShell
      title="Courier Returns"
      subtitle="Operational courier return requests — not posted sale returns. They do not change AR, stock, or P&amp;L until an authorized sales return is posted."
      range={range}
      onRangeChange={setRange}
      status={filters.status}
      onStatusChange={(v) => setFilters({ status: v })}
      statusOptions={[
        { value: 'pending', label: 'Pending' },
        { value: 'approved', label: 'Approved' },
        { value: 'rejected', label: 'Rejected' },
        { value: 'completed', label: 'Completed' },
      ]}
      onApplyPreset={applyPreset}
      onClearFilters={clearFilters}
      activeFilterCount={activeCount}
      filtersForMobile={filters}
      onExport={() =>
        reportsRepository.exportReportCsv(
          `courier-returns-${range.from}-${range.to}.csv`,
          ['Status', 'Courier', 'Tracking', 'Reason', 'Created'],
          data.map((r) => {
            const c = r.courier_companies as unknown as { name: string } | null
            const p = r.courier_parcels as unknown as { tracking_no: string | null } | null
            return [
              r.status,
              c?.name || '',
              p?.tracking_no || '',
              r.courier_reason || '',
              r.created_at,
            ]
          }),
        )
      }
    >
      {isLoading ? <p className="text-sm text-[#6B7280]">Loading…</p> : null}
      {error ? <p className="text-sm text-[#E11D48]">Failed to load.</p> : null}
      <div className="overflow-x-auto rounded-2xl border border-border bg-white">
        <Table className="min-w-[640px]">
          <TableHeader>
            <TableRow>
              <TableHead className="text-left">Status</TableHead>
              <TableHead className="text-left">Courier</TableHead>
              <TableHead className="text-left">Tracking</TableHead>
              <TableHead className="text-left">Created</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((r) => {
              const c = r.courier_companies as unknown as { name: string } | null
              const p = r.courier_parcels as unknown as { tracking_no: string | null } | null
              return (
                <TableRow key={r.id}>
                  <TableCell>
                          <RecordStatusBadge status={r.status} />
                        </TableCell>
                  <TableCell>{c?.name || '—'}</TableCell>
                  <TableCell>{p?.tracking_no || '—'}</TableCell>
                  <TableCell>{new Date(r.created_at).toLocaleDateString()}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
    </ReportShell>
  )
}
