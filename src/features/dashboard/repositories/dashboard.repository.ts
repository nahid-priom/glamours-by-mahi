import { filterAmarBranches } from '@/config/amar-branches'
import { supabase } from '@/lib/supabase/client'

export type DashboardBranch = { id: string; name: string; code: string }

function numOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

export type DashboardAlert = {
  id: string
  severity: 'critical' | 'warning' | 'info'
  title: string
  detail: string
  href: string
  count: number
}

export type DashboardOverview = {
  kpis: {
    todaySales: number
    grossSales?: number
    returnAmount?: number
    todayCollection: number
    todayExpenses: number
    netCashFlow: number
    customerDue: number
    supplierDue: number
    customerAdvance?: number
    supplierAdvance?: number
    dueScope?: 'organization' | 'branch'
    lowStockCount: number
    negativeStockCount?: number
    parcelsSent?: number
    productsSold?: number
    stockValuation: number | null
    stockCost: number | null
    onlineOrders?: number
    returnsToday?: number
    profitToday?: number
    grossProfit?: number
    cogsToday?: number
    totalProducts?: number
    trends: {
      sales: number | null
      collection: number | null
      expenses: number | null
      profit: number | null
      netCashFlow: number | null
    }
  }
  salesOverview: Array<{ date: string; label: string; sales: number; collection: number }>
  salesByCategory: Array<{ category: string; sales: number; count: number; percent: number }>
  categoryTotal: number
  channelPerformance: Array<{ channel: string; sales: number; count: number }>
  channelTotal: number
  orderStatuses: {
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
  topProducts: Array<{
    rank: number
    productId: string
    name: string
    sku?: string
    qty: number
    revenue: number
    image: string
  }>
  slowMovingProducts: Array<{
    productId: string
    name: string
    stock: number
    qty: number
    revenue: number
    image: string
    lastSaleAt?: string | null
    daysWithoutSale?: number | null
  }>
  variantPerformance: Array<{
    variantId: string
    productId: string
    productName: string
    variantName: string
    qty: number
    revenue: number
    stock?: number
    image: string
  }>
  businessAlerts: DashboardAlert[]
  flashSaleOverview: {
    available: boolean
    metricsAvailable?: boolean
    reason?: string
    enabled?: boolean
    title?: string
    endsAt?: string | null
    linkUrl?: string
    activeCampaigns: number
    unitsSold: number | null
    revenue: number | null
  }
  branchPerformance: Array<{
    id: string
    name: string
    sales: number
    collection: number
    profit: number
  }>
  lowStockProducts: Array<{
    productId: string
    productName: string
    branchName: string
    qty: number
    image: string
  }>
  cashFlowTrend: Array<{
    date: string
    label: string
    income: number
    expense: number
    profit: number
  }>
  attendanceToday: {
    present: number
    late: number
    absent: number
    leave: number
    employees: Array<{
      id: string
      name: string
      role: string
      status: string
      checkIn: string
    }>
  }
  recentActivity: Array<{
    id: string
    action: string
    userName: string
    details: string
    created_at: string
    invoiceNo?: string
    customerName?: string
    amount?: number
    paymentStatus?: string
  }>
  accounts: Array<{ id: string; name: string; balance: number }>
  refreshedAt?: string
}

type UntypedRpc = (fn: string, args?: object) => Promise<{ data: unknown; error: { message: string; code?: string } | null }>
const untypedRpc = supabase.rpc.bind(supabase) as unknown as UntypedRpc

export type DashboardQueryParams = {
  branchId?: string | null
  dateFrom?: string | null
  dateTo?: string | null
}

function dayStartIso(d = new Date()) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x.toISOString()
}

function dayEndIso(d = new Date()) {
  const x = new Date(d)
  x.setHours(23, 59, 59, 999)
  return x.toISOString()
}

function num(v: unknown): number {
  const n = Number(v ?? 0)
  return Number.isFinite(n) ? n : 0
}

function mapAlert(a: Record<string, unknown>): DashboardAlert {
  const sev = String(a.severity ?? 'info')
  return {
    id: String(a.id ?? ''),
    severity: sev === 'critical' || sev === 'warning' ? sev : 'info',
    title: String(a.title ?? ''),
    detail: String(a.detail ?? ''),
    href: String(a.href ?? '/dashboard'),
    count: num(a.count),
  }
}

function mapRpcOverview(raw: Record<string, unknown>): DashboardOverview {
  const kpis = (raw.kpis ?? {}) as Record<string, unknown>
  const trends = (kpis.trends ?? {}) as Record<string, unknown>
  const flash = (raw.flashSaleOverview ?? {}) as Record<string, unknown>

  // Tolerate legacy RPC keys (name/amount) until migration is applied.
  const categoryRows = (raw.salesByCategory ?? []) as Array<Record<string, unknown>>
  const lowStockRows = (raw.lowStockProducts ?? []) as Array<Record<string, unknown>>

  return {
    kpis: {
      todaySales: num(kpis.todaySales),
      grossSales: numOrNull(kpis.grossSales) ?? undefined,
      returnAmount: numOrNull(kpis.returnAmount) ?? undefined,
      todayCollection: num(kpis.todayCollection),
      todayExpenses: num(kpis.todayExpenses),
      netCashFlow: num(kpis.netCashFlow),
      customerDue: num(kpis.customerDue),
      supplierDue: num(kpis.supplierDue),
      customerAdvance: num(kpis.customerAdvance),
      supplierAdvance: num(kpis.supplierAdvance),
      dueScope: kpis.dueScope === 'branch' ? 'branch' : 'organization',
      lowStockCount: num(kpis.lowStockCount),
      negativeStockCount: num(kpis.negativeStockCount),
      parcelsSent: num(kpis.parcelsSent),
      productsSold: num(kpis.productsSold),
      stockValuation: kpis.stockValuation == null ? null : num(kpis.stockValuation),
      stockCost: kpis.stockCost == null ? null : num(kpis.stockCost),
      onlineOrders: num(kpis.onlineOrders),
      returnsToday: num(kpis.returnsToday),
      profitToday: num(kpis.profitToday),
      grossProfit: numOrNull(kpis.grossProfit) ?? undefined,
      cogsToday: numOrNull(kpis.cogsToday) ?? undefined,
      totalProducts: num(kpis.totalProducts),
      trends: {
        sales: numOrNull(trends.sales),
        collection: numOrNull(trends.collection),
        expenses: numOrNull(trends.expenses),
        profit: numOrNull(trends.profit),
        netCashFlow: numOrNull(trends.netCashFlow),
      },
    },
    salesOverview: ((raw.salesOverview ?? []) as Array<Record<string, unknown>>).map((d) => {
      const date = String(d.date ?? '')
      const label =
        String(d.label ?? '').trim() ||
        (date
          ? new Date(`${date.slice(0, 10)}T12:00:00+06:00`).toLocaleDateString('en-GB', {
              weekday: 'short',
              timeZone: 'Asia/Dhaka',
            })
          : '')
      return {
        date,
        label,
        sales: num(d.sales),
        collection: num(d.collection),
      }
    }),
    salesByCategory: categoryRows.map((c) => ({
      category: String(c.category ?? c.name ?? 'Uncategorized'),
      sales: num(c.sales ?? c.amount),
      count: num(c.count),
      percent: num(c.percent),
    })),
    categoryTotal: num(raw.categoryTotal),
    channelPerformance: ((raw.channelPerformance ?? []) as Array<Record<string, unknown>>).map((c) => ({
      channel: String(c.channel ?? 'other'),
      sales: num(c.sales),
      count: num(c.count),
    })),
    channelTotal: num(raw.channelTotal),
    orderStatuses: (() => {
      const os = (raw.orderStatuses ?? {}) as Record<string, unknown>
      return {
        pending: num(os.pending),
        readyToShip: num(os.readyToShip),
        courierBooked: num(os.courierBooked),
        inTransit: num(os.inTransit),
        deliveredToday: num(os.deliveredToday),
        returnedToday: num(os.returnedToday),
        failed: num(os.failed),
        codPending: os.codPending == null ? null : num(os.codPending),
        codReceived: os.codReceived == null ? null : num(os.codReceived),
        courierCharges: os.courierCharges == null ? null : num(os.courierCharges),
        parcelsSent: num(os.parcelsSent),
      }
    })(),
    topProducts: ((raw.topProducts ?? []) as Array<Record<string, unknown>>).map((p) => ({
      rank: num(p.rank),
      productId: String(p.productId ?? ''),
      name: String(p.name ?? ''),
      sku: p.sku != null ? String(p.sku) : undefined,
      qty: num(p.qty),
      revenue: num(p.revenue),
      image: String(p.image ?? ''),
    })),
    slowMovingProducts: ((raw.slowMovingProducts ?? []) as Array<Record<string, unknown>>).map((p) => ({
      productId: String(p.productId ?? ''),
      name: String(p.name ?? ''),
      stock: num(p.stock),
      qty: num(p.qty),
      revenue: num(p.revenue),
      image: String(p.image ?? ''),
      lastSaleAt: p.lastSaleAt != null ? String(p.lastSaleAt) : null,
      daysWithoutSale: p.daysWithoutSale == null ? null : num(p.daysWithoutSale),
    })),
    variantPerformance: ((raw.variantPerformance ?? []) as Array<Record<string, unknown>>).map((p) => ({
      variantId: String(p.variantId ?? ''),
      productId: String(p.productId ?? ''),
      productName: String(p.productName ?? ''),
      variantName: String(p.variantName ?? ''),
      qty: num(p.qty),
      revenue: num(p.revenue),
      stock: p.stock == null ? undefined : num(p.stock),
      image: String(p.image ?? ''),
    })),
    businessAlerts: ((raw.businessAlerts ?? []) as Array<Record<string, unknown>>).map(mapAlert),
    flashSaleOverview: {
      available: Boolean(flash.available),
      metricsAvailable: flash.metricsAvailable === true,
      reason: flash.reason != null ? String(flash.reason) : undefined,
      enabled: flash.enabled === true,
      title: flash.title != null ? String(flash.title) : undefined,
      endsAt: flash.endsAt != null ? String(flash.endsAt) : null,
      linkUrl: flash.linkUrl != null ? String(flash.linkUrl) : undefined,
      activeCampaigns: num(flash.activeCampaigns),
      // null when campaign ledger missing — never coerce unavailable metrics to 0
      unitsSold: flash.unitsSold == null || flash.unitsSold === '' ? null : num(flash.unitsSold),
      revenue: flash.revenue == null || flash.revenue === '' ? null : num(flash.revenue),
    },
    branchPerformance: ((raw.branchPerformance ?? []) as Array<Record<string, unknown>>).map((b) => ({
      id: String(b.id ?? ''),
      name: String(b.name ?? ''),
      sales: num(b.sales),
      collection: num(b.collection),
      profit: num(b.profit),
    })),
    lowStockProducts: lowStockRows.map((p) => ({
      productId: String(p.productId ?? p.id ?? ''),
      productName: String(p.productName ?? p.name ?? ''),
      branchName: String(p.branchName ?? ''),
      qty: num(p.qty ?? p.quantity),
      image: String(p.image ?? ''),
    })),
    cashFlowTrend: ((raw.cashFlowTrend ?? []) as Array<Record<string, unknown>>).map((d) => ({
      date: String(d.date ?? ''),
      label: String(d.label ?? ''),
      income: num(d.income),
      expense: num(d.expense),
      profit: num(d.profit),
    })),
    attendanceToday: {
      present: num((raw.attendanceToday as Record<string, unknown> | undefined)?.present),
      late: num((raw.attendanceToday as Record<string, unknown> | undefined)?.late),
      absent: num((raw.attendanceToday as Record<string, unknown> | undefined)?.absent),
      leave: num((raw.attendanceToday as Record<string, unknown> | undefined)?.leave),
      employees: ((raw.attendanceToday as Record<string, unknown> | undefined)?.employees as Array<Record<string, unknown>> ?? []).map((e) => ({
        id: String(e.id ?? ''),
        name: String(e.name ?? ''),
        role: String(e.role ?? ''),
        status: String(e.status ?? ''),
        checkIn: String(e.checkIn ?? ''),
      })),
    },
    recentActivity: ((raw.recentActivity ?? []) as Array<Record<string, unknown>>).map((a) => ({
      id: String(a.id ?? ''),
      action: String(a.action ?? ''),
      userName: String(a.userName ?? ''),
      details: String(a.details ?? ''),
      created_at: String(a.created_at ?? ''),
      invoiceNo: a.invoiceNo != null ? String(a.invoiceNo) : undefined,
      customerName: a.customerName != null ? String(a.customerName) : undefined,
      amount: a.amount != null ? num(a.amount) : undefined,
      paymentStatus: a.paymentStatus != null ? String(a.paymentStatus) : undefined,
    })),
    accounts: ((raw.accounts ?? []) as Array<Record<string, unknown>>).map((a) => ({
      id: String(a.id ?? ''),
      name: String(a.name ?? ''),
      balance: num(a.balance),
    })),
    refreshedAt: raw.refreshedAt ? String(raw.refreshedAt) : undefined,
  }
}


export async function listDashboardBranches(): Promise<DashboardBranch[]> {
  const { data, error } = await supabase
    .from('branches')
    .select('id, name, code')
    .eq('is_active', true)
    .is('deleted_at', null)
  if (error) throw error
  // Amar 1–5 order (Head Office → Showroom 01–04); never alphabetical.
  return filterAmarBranches((data ?? []).filter((b) => !b.code.includes('WH')))
}

export async function getDashboardOverview(params: DashboardQueryParams = {}): Promise<DashboardOverview> {
  const branchId = params.branchId ?? null
  const dateFrom = params.dateFrom ?? dayStartIso()
  const dateTo = params.dateTo ?? dayEndIso()

  const { data, error } = await untypedRpc('get_dashboard_overview', {
    p_branch_id: branchId,
    p_date_from: dateFrom,
    p_date_to: dateTo,
  })

  if (!error && data && typeof data === 'object') {
    return mapRpcOverview(data as Record<string, unknown>)
  }

  // Do not fall back to unbounded multi-table client scans (customers/sales full reads).
  const message = error?.message || 'get_dashboard_overview returned empty payload'
  throw new Error(`Dashboard overview unavailable: ${message}`)
}

export const dashboardRepository = {
  listDashboardBranches,
  getDashboardOverview,
}
