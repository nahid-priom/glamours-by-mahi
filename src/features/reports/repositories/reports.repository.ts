import { supabase } from '@/lib/supabase/client'
import { toQueryBounds } from '@/lib/datetime/bd'
import { downloadCsv } from '@/lib/format'
import { defaultPeriodRange } from '../reports.filters'

const untypedRpc = supabase.rpc.bind(supabase) as unknown as (
  fn: string,
  args?: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error: { message: string } | null }>

export type ReportRange = { from: string; to: string }

export type SalesReportFilters = ReportRange & {
  branchId?: string | null
  customerId?: string | null
  salespersonId?: string | null
  search?: string | null
  channel?: string | null
  page?: number
  pageSize?: number
}

export type InventoryReportPage = {
  rows: InventoryBalanceRow[]
  totalCount: number
  page: number
  pageSize: number
  qtyTotal: number
  costTotal: number
}

type InventoryBalanceRow = {
  id: string
  quantity: number
  average_unit_cost: number | null
  variant_id: string
  location_id: string
  product_variants: unknown
  stock_locations: unknown
}

function defaultRange(): ReportRange {
  return defaultPeriodRange()
}

function rangeBounds(range: ReportRange) {
  const b = toQueryBounds(range.from, range.to)
  return { fromIso: b.fromIso!, toIso: b.toIso! }
}

function salesRpcParams(filters: SalesReportFilters) {
  const { fromIso, toIso } = rangeBounds(filters)
  return {
    p_date_from: fromIso,
    p_date_to: toIso,
    p_branch_id: filters.branchId ?? null,
    p_customer_id: filters.customerId ?? null,
    p_salesperson_id: filters.salespersonId ?? null,
    p_channel: filters.channel ?? null,
    p_search: filters.search ?? null,
  }
}

function salesGroupRpcParams(filters: SalesReportFilters) {
  const { fromIso, toIso } = rangeBounds(filters)
  return {
    p_date_from: fromIso,
    p_date_to: toIso,
    p_branch_id: filters.branchId ?? null,
  }
}

type SalesGroupRow = {
  group_id: string
  sales: number
  total: number
  discount?: number
  due?: number
  paid?: number
}

type PartyDuePayload = {
  total_count?: number
  due_total?: number
  page?: number
  page_size?: number
  rows?: Array<Record<string, unknown>>
}

async function salesReport(filters: SalesReportFilters) {
  const page = Math.max(1, filters.page ?? 1)
  const pageSize = Math.min(200, Math.max(1, filters.pageSize ?? 100))

  const { data, error } = await untypedRpc('get_sales_report_page', {
    ...salesRpcParams(filters),
    p_page: page,
    p_page_size: pageSize,
  })
  if (error) throw new Error(error.message)

  const payload = data as { rows?: unknown[] } | null
  return (payload?.rows ?? []) as Array<{
    id: string
    invoice_no: string
    channel: string | null
    order_source: string | null
    subtotal: number
    discount: number
    tax: number
    shipping: number
    grand_total: number
    paid_total: number
    due_total: number
    completed_at: string
    branch_id: string
    salesperson_id: string | null
    customer_id: string | null
    customers: { name: string } | null
  }>
}

/** Full-filter sales KPIs from the same completed-sales set (not page slice). */
async function salesRegisterSummary(filters: SalesReportFilters) {
  const { data, error } = await untypedRpc('get_sales_report_summary', salesRpcParams(filters))
  if (error) throw new Error(error.message)

  const s = (data ?? {}) as Record<string, unknown>
  return {
    transactions: Number(s.transactions ?? 0),
    grossSales: Number(s.grossSales ?? 0),
    totalDiscount: Number(s.totalDiscount ?? 0),
    salesReturns: Number(s.salesReturns ?? 0),
    netSales: Number(s.netSales ?? 0),
    receivedAmount: Number(s.receivedAmount ?? 0),
    outstandingAmount: Number(s.outstandingAmount ?? 0),
  }
}

export type ReturnsReportFilters = ReportRange & {
  branchId?: string | null
  status?: string | null
  search?: string | null
}

async function salesReturnsReport(filters: ReturnsReportFilters) {
  const { fromIso, toIso } = rangeBounds(filters)
  let q = supabase
    .from('sale_returns')
    .select(
      `id, return_no, status, total, reason, created_at, approved_at, branch_id, sale_id,
       sales(invoice_no, customers(name)),
       sale_return_items(id, qty, line_total, unit_price, condition, variant_id, product_variants(sku, name, products(name)))`,
    )
    .is('deleted_at', null)
    .gte('created_at', fromIso)
    .lte('created_at', toIso)
    .order('created_at', { ascending: false })

  if (filters.status) {
    q = q.eq('status', filters.status)
  } else {
    q = q.in('status', ['approved', 'completed'])
  }
  if (filters.branchId) q = q.eq('branch_id', filters.branchId)

  const { data, error } = await q.limit(500)
  if (error) throw error

  const needle = filters.search?.trim().toLowerCase()
  if (!needle) return data ?? []

  return (data ?? []).filter((r) => {
    const sale = r.sales as unknown as {
      invoice_no?: string
      customers?: { name?: string } | null
    } | null
    return (
      r.return_no?.toLowerCase().includes(needle) ||
      (sale?.invoice_no || '').toLowerCase().includes(needle) ||
      (sale?.customers?.name || '').toLowerCase().includes(needle) ||
      (r.reason || '').toLowerCase().includes(needle)
    )
  })
}

async function channelPerformanceReport(filters: SalesReportFilters) {
  const { data, error } = await untypedRpc('get_sales_group_summary', {
    ...salesGroupRpcParams(filters),
    p_group_by: 'channel',
  })
  if (error) throw new Error(error.message)

  const groups = (Array.isArray(data) ? data : []) as SalesGroupRow[]
  return groups.map((row) => {
    const channel =
      row.group_id === 'unknown' ? 'other' : row.group_id.toLowerCase() || 'other'
    const orders = Number(row.sales ?? 0)
    const revenue = Number(row.total ?? 0)
    const due = Number(row.due ?? 0)
    return {
      channel,
      orders,
      revenue,
      due,
      avgOrderValue: orders > 0 ? revenue / orders : 0,
    }
  })
}

export type CodSettlementFilters = ReportRange & { status?: string | null }

async function codSettlementReport(filters: CodSettlementFilters) {
  const { fromIso, toIso } = rangeBounds(filters)
  let q = supabase
    .from('courier_settlements')
    .select(
      'id, status, cod_amount, courier_charge, return_charge, settlement_amount, settlement_date, created_at, courier_companies(name), courier_parcels(tracking_no)',
    )
    .is('deleted_at', null)
    .gte('created_at', fromIso)
    .lte('created_at', toIso)
    .order('created_at', { ascending: false })

  if (filters.status) q = q.eq('status', filters.status)

  const { data, error } = await q
  if (error) throw error
  return data ?? []
}

async function customerDueTotal(): Promise<number> {
  const { data, error } = await untypedRpc('get_party_due_report', {
    p_party_type: 'customer',
    p_search: null,
    p_page: 1,
    p_page_size: 1,
  })
  if (error) throw new Error(error.message)
  return Number((data as PartyDuePayload | null)?.due_total ?? 0)
}

export type PurchasesReportFilters = ReportRange & {
  branchId?: string | null
  supplierId?: string | null
  search?: string | null
}

async function purchasesReport(filters: PurchasesReportFilters) {
  const { fromIso, toIso } = rangeBounds(filters)
  let q = supabase
    .from('purchases')
    .select(
      'id, invoice_no, grand_total, paid_total, due_total, discount, completed_at, branch_id, supplier_id, suppliers(name)',
    )
    .is('deleted_at', null)
    .eq('status', 'completed')
    .gte('completed_at', fromIso)
    .lte('completed_at', toIso)
    .order('completed_at', { ascending: false })

  if (filters.branchId) q = q.eq('branch_id', filters.branchId)
  if (filters.supplierId) q = q.eq('supplier_id', filters.supplierId)

  const { data, error } = await q.limit(500)
  if (error) throw error

  const needle = filters.search?.trim().toLowerCase()
  if (!needle) return data ?? []

  return (data ?? []).filter((r) => {
    const s = r.suppliers as unknown as { name?: string } | null
    return (
      r.invoice_no?.toLowerCase().includes(needle) ||
      (s?.name || '').toLowerCase().includes(needle)
    )
  })
}

async function purchasesRegisterSummary(filters: PurchasesReportFilters) {
  const rows = await purchasesReport(filters)
  return {
    transactions: rows.length,
    grossPurchases: rows.reduce((s, r) => s + Number(r.grand_total ?? 0) + Number(r.discount ?? 0), 0),
    purchaseDiscount: rows.reduce((s, r) => s + Number(r.discount ?? 0), 0),
    netPurchases: rows.reduce((s, r) => s + Number(r.grand_total ?? 0), 0),
    paidAmount: rows.reduce((s, r) => s + Number(r.paid_total ?? 0), 0),
    outstandingAmount: rows.reduce((s, r) => s + Number(r.due_total ?? 0), 0),
  }
}

export type InventoryListFilters = {
  branchId?: string | null
  search?: string | null
  page?: number
  pageSize?: number
}

async function inventoryReport(
  filters: InventoryListFilters = {},
): Promise<InventoryReportPage> {
  const page = Math.max(1, filters.page ?? 1)
  const pageSize = Math.min(200, Math.max(25, filters.pageSize ?? 50))
  const from = (page - 1) * pageSize
  const to = from + pageSize - 1

  const { data: totalsData, error: totalsErr } = await untypedRpc('get_inventory_balance_totals', {
    p_branch_id: filters.branchId ?? null,
  })
  if (totalsErr) throw new Error(totalsErr.message)
  const totals = (totalsData ?? {}) as {
    row_count?: number
    qty_total?: number
    cost_total?: number
  }
  const qtyTotal = Number(totals.qty_total ?? 0)
  const costTotal = Number(totals.cost_total ?? 0)
  const count = totals.row_count ?? null

  let pageQ = filters.branchId
    ? supabase
        .from('inventory_balances')
        .select(
          'id, quantity, average_unit_cost, variant_id, location_id, product_variants(sku, name, barcode, products(name, brand_id)), stock_locations!inner(name, branch_id)',
        )
        .is('deleted_at', null)
        .gt('quantity', 0)
        .eq('stock_locations.branch_id', filters.branchId)
        .order('quantity', { ascending: true })
        .range(from, to)
    : supabase
        .from('inventory_balances')
        .select(
          'id, quantity, average_unit_cost, variant_id, location_id, product_variants(sku, name, barcode, products(name, brand_id)), stock_locations(name, branch_id)',
        )
        .is('deleted_at', null)
        .gt('quantity', 0)
        .order('quantity', { ascending: true })
        .range(from, to)

  const { data, error } = await pageQ
  if (error) throw error

  let rows = (data ?? []) as unknown as InventoryBalanceRow[]
  const needle = filters.search?.trim().toLowerCase()
  if (needle) {
    rows = rows.filter((r) => {
      const v = r.product_variants as unknown as {
        sku?: string
        name?: string | null
        products?: { name?: string } | null
      } | null
      return (
        (v?.sku || '').toLowerCase().includes(needle) ||
        (v?.name || '').toLowerCase().includes(needle) ||
        (v?.products?.name || '').toLowerCase().includes(needle)
      )
    })
  }

  return {
    rows,
    totalCount: count ?? rows.length,
    page,
    pageSize,
    qtyTotal,
    costTotal,
  }
}

async function customerDueReport(search?: string | null) {
  const { data, error } = await untypedRpc('get_party_due_report', {
    p_party_type: 'customer',
    p_search: search ?? null,
    p_page: 1,
    p_page_size: 200,
  })
  if (error) throw new Error(error.message)
  const payload = data as PartyDuePayload | null
  return (payload?.rows ?? []) as Array<{
    id: string
    name: string
    phone: string | null
    current_due: number
    total_spent: number
    total_paid: number
  }>
}

async function supplierDueReport(search?: string | null) {
  const { data, error } = await untypedRpc('get_party_due_report', {
    p_party_type: 'supplier',
    p_search: search ?? null,
    p_page: 1,
    p_page_size: 200,
  })
  if (error) throw new Error(error.message)
  const payload = data as PartyDuePayload | null
  return (payload?.rows ?? []) as Array<{
    id: string
    name: string
    phone: string | null
    current_due: number
  }>
}

async function loadBranchNames(ids: string[]) {
  const unique = [...new Set(ids.filter((id) => id && id !== 'unknown'))]
  if (!unique.length) return new Map<string, string>()
  const { data, error } = await supabase.from('branches').select('id, name').in('id', unique)
  if (error) throw error
  return new Map((data ?? []).map((b) => [b.id, b.name]))
}

async function loadSalespersonNames(ids: string[]) {
  const unique = [...new Set(ids.filter((id) => id && id !== 'unassigned'))]
  if (!unique.length) return new Map<string, string>()
  const { data, error } = await supabase
    .from('employees')
    .select('id, full_name')
    .in('id', unique)
  if (error) {
    const { data: profiles, error: pErr } = await supabase
      .from('profiles')
      .select('id, full_name')
      .in('id', unique)
    if (pErr) throw error
    return new Map((profiles ?? []).map((p) => [p.id, p.full_name || p.id]))
  }
  return new Map((data ?? []).map((e) => [e.id, e.full_name || e.id]))
}

async function branchReport(filters: SalesReportFilters) {
  const { data, error } = await untypedRpc('get_sales_group_summary', {
    ...salesGroupRpcParams(filters),
    p_group_by: 'branch',
  })
  if (error) throw new Error(error.message)

  const groups = (Array.isArray(data) ? data : []) as SalesGroupRow[]
  const names = await loadBranchNames(groups.map((g) => g.group_id))
  const grand = groups.reduce((s, g) => s + Number(g.total ?? 0), 0)
  return groups
    .map((g) => {
      const branchId = g.group_id
      const sales = Number(g.sales ?? 0)
      const total = Number(g.total ?? 0)
      return {
        branchId,
        sales,
        total,
        discount: Number(g.discount ?? 0),
        due: Number(g.due ?? 0),
        branchName: branchId === 'unknown' ? 'Unassigned' : names.get(branchId) || branchId,
        contributionPct: grand > 0 ? (total / grand) * 100 : 0,
        avgTransaction: sales > 0 ? total / sales : 0,
      }
    })
    .sort((a, b) => b.total - a.total)
}

async function salespersonReport(filters: SalesReportFilters) {
  const { data, error } = await untypedRpc('get_sales_group_summary', {
    ...salesGroupRpcParams(filters),
    p_group_by: 'salesperson',
  })
  if (error) throw new Error(error.message)

  const groups = (Array.isArray(data) ? data : []) as SalesGroupRow[]
  const names = await loadSalespersonNames(groups.map((g) => g.group_id))
  return groups
    .map((g) => {
      const salespersonId = g.group_id
      const sales = Number(g.sales ?? 0)
      const total = Number(g.total ?? 0)
      return {
        salespersonId,
        sales,
        total,
        due: Number(g.due ?? 0),
        salespersonName:
          salespersonId === 'unassigned'
            ? 'Unassigned'
            : names.get(salespersonId) || salespersonId,
        avgTransaction: sales > 0 ? total / sales : 0,
      }
    })
    .sort((a, b) => b.total - a.total)
}

async function productPerformanceReport(
  filters: SalesReportFilters,
  level: 'product' | 'variant' = 'variant',
) {
  const { fromIso, toIso } = rangeBounds(filters)
  const { data, error } = await untypedRpc('get_product_performance_report', {
    p_date_from: fromIso,
    p_date_to: toIso,
    p_branch_id: filters.branchId ?? null,
    p_level: level,
    p_limit: 500,
  })
  if (error) throw new Error(error.message)

  const rows = (Array.isArray(data) ? data : []) as Array<Record<string, unknown>>
  return rows.map((row) => ({
    key: String(row.key ?? ''),
    label: String(row.label ?? ''),
    sku: String(row.sku ?? ''),
    variantName: String(row.variantName ?? ''),
    qty: Number(row.qty ?? 0),
    returnedQty: Number(row.returnedQty ?? 0),
    revenue: Number(row.revenue ?? 0),
    returnValue: Number(row.returnValue ?? 0),
    cogs: Number(row.cogs ?? 0),
    variantId: String(row.variantId ?? row.key ?? ''),
    netQty: Number(row.netQty ?? 0),
    netRevenue: Number(row.netRevenue ?? 0),
    netCogs: Number(row.netCogs ?? 0),
    grossProfit: Number(row.grossProfit ?? 0),
    marginPct: Number(row.marginPct ?? 0),
  }))
}

export type CourierReturnsFilters = ReportRange & { status?: string | null }

async function courierReturnsReport(filters: CourierReturnsFilters) {
  const { fromIso, toIso } = rangeBounds(filters)
  let q = supabase
    .from('courier_return_requests')
    .select(
      'id, status, courier_reason, rejection_reason, created_at, reviewed_at, courier_companies(name), courier_parcels(tracking_no)',
    )
    .is('deleted_at', null)
    .gte('created_at', fromIso)
    .lte('created_at', toIso)
    .order('created_at', { ascending: false })

  if (filters.status) q = q.eq('status', filters.status)

  const { data, error } = await q
  if (error) throw error
  return data ?? []
}

async function supplierDueTotal(): Promise<number> {
  const { data, error } = await untypedRpc('get_party_due_report', {
    p_party_type: 'supplier',
    p_search: null,
    p_page: 1,
    p_page_size: 1,
  })
  if (error) throw new Error(error.message)
  return Number((data as PartyDuePayload | null)?.due_total ?? 0)
}

async function outstandingCodSettlementTotal(range: ReportRange): Promise<number> {
  const rows = await codSettlementReport({ ...range, status: 'pending' })
  return rows.reduce((s, r) => s + Number(r.cod_amount ?? 0), 0)
}

/**
 * Export CSV with spreadsheet-injection guard.
 * Leading = + - @ are prefixed with a single quote.
 */
export function exportReportCsv(
  filename: string,
  headers: string[],
  rows: (string | number)[][],
) {
  const sanitize = (cell: string | number): string | number => {
    if (typeof cell !== 'string') return cell
    if (/^[=+\-@]/.test(cell)) return `'${cell}`
    return cell
  }
  downloadCsv(
    filename,
    headers,
    rows.map((row) => row.map(sanitize)),
  )
}

export const reportsRepository = {
  defaultRange,
  salesReport,
  salesRegisterSummary,
  salesReturnsReport,
  channelPerformanceReport,
  codSettlementReport,
  customerDueTotal,
  supplierDueTotal,
  outstandingCodSettlementTotal,
  purchasesReport,
  purchasesRegisterSummary,
  inventoryReport,
  customerDueReport,
  supplierDueReport,
  branchReport,
  salespersonReport,
  productPerformanceReport,
  courierReturnsReport,
  exportReportCsv,
}
