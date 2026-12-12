import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Calendar, Loader2 } from 'lucide-react'
import { AppDateField } from '@/components/date-picker'
import { useAuth } from '@/features/auth/auth.context'
import { addDaysYmd, formatDisplayYmd, startOfMonthYmd, todayYmd } from '@/lib/datetime/bd'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { DashboardKpiCard } from './components/DashboardKpiCard'
import { LowStockCard } from './components/LowStockCard'
import { QuickActions } from './components/QuickActions'
import { RecentSalesTable } from './components/RecentSalesTable'
import { useDashboardOverview } from './hooks/use-dashboard-overview'

const SalesOverviewChart = lazy(() =>
  import('./components/SalesOverviewChart').then((m) => ({ default: m.SalesOverviewChart })),
)
const SalesByCategoryChart = lazy(() =>
  import('./components/SalesByCategoryChart').then((m) => ({ default: m.SalesByCategoryChart })),
)

function ChartBlock({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex h-[220px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <Loader2 className="h-6 w-6 animate-spin text-slate-400" aria-hidden />
        </div>
      }
    >
      {children}
    </Suspense>
  )
}

/** Hide fabricated 0% trends when both current value and reported delta are zero. */
function meaningfulTrend(trend: number | null | undefined, current: number): number | null {
  if (trend == null || !Number.isFinite(trend)) return null
  if (trend === 0 && current === 0) return null
  return trend
}

function buildFilterQuery(branchId: string, dateFrom: string | null, dateTo: string | null) {
  const params = new URLSearchParams()
  if (branchId) params.set('branch_id', branchId)
  if (dateFrom) params.set('date_from', dateFrom)
  if (dateTo) params.set('date_to', dateTo)
  const qs = params.toString()
  return qs ? `?${qs}` : ''
}

export function DashboardPage() {
  const { profile, activeBranchId, setActiveBranchId } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()

  // Header BranchSwitcher is the single SSOT (auth + localStorage).
  const branchId = activeBranchId ?? ''
  const dateFrom = searchParams.get('date_from')
  const dateTo = searchParams.get('date_to')
  const [branchScopeReady, setBranchScopeReady] = useState(false)
  const deepLinkHandled = useRef(false)

  // One-shot deep link: /dashboard?branch_id=… seeds the header SSOT once on mount.
  useEffect(() => {
    if (deepLinkHandled.current) return
    deepLinkHandled.current = true
    const urlBranch = searchParams.get('branch_id')
    if (urlBranch) {
      setActiveBranchId(urlBranch)
    }
    setBranchScopeReady(true)
    // Intentionally mount-only: header remains SSOT after hydrate.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Keep shareable URL in sync with header SSOT (never let a stale URL override the header).
  useEffect(() => {
    if (!branchScopeReady) return
    const urlBranch = searchParams.get('branch_id') ?? ''
    const desired = activeBranchId ?? ''
    if (urlBranch === desired) return
    const params = new URLSearchParams(searchParams)
    if (desired) params.set('branch_id', desired)
    else params.delete('branch_id')
    setSearchParams(params, { replace: true })
  }, [branchScopeReady, activeBranchId, searchParams, setSearchParams])

  const filterSuffix = useMemo(
    () => buildFilterQuery(branchId, dateFrom, dateTo),
    [branchId, dateFrom, dateTo],
  )

  const { data, isLoading, error, refetch } = useDashboardOverview(branchId)
  const [customPickerOpen, setCustomPickerOpen] = useState(false)

  const salesSpark = data?.salesOverview.map((d) => d.sales) ?? []
  const collectionSpark = data?.salesOverview.map((d) => d.collection) ?? []

  function onDateChange(key: 'date_from' | 'date_to', value: string) {
    const params = new URLSearchParams(searchParams)
    if (value) params.set(key, value)
    else params.delete(key)
    setCustomPickerOpen(true)
    setSearchParams(params, { replace: true })
  }

  const effectiveFrom = dateFrom || todayYmd()
  const effectiveTo = dateTo || todayYmd()
  const isSingleToday = effectiveFrom === todayYmd() && effectiveTo === todayYmd()
  const periodLabel =
    effectiveFrom === effectiveTo ? formatDisplayYmd(effectiveFrom) : `${effectiveFrom} → ${effectiveTo}`
  const salesTitle = isSingleToday ? "Today's Sales" : `Sales (${periodLabel})`
  const collectionTitle = isSingleToday ? 'Collection' : `Collection (${periodLabel})`
  const expensesTitle = isSingleToday ? 'Expenses' : `Expenses (${periodLabel})`
  const profitTitle = isSingleToday ? 'Net Profit' : `Net Profit (${periodLabel})`

  function applyPreset(from: string, to: string) {
    const params = new URLSearchParams(searchParams)
    params.set('date_from', from)
    params.set('date_to', to)
    setCustomPickerOpen(false)
    setSearchParams(params, { replace: true })
  }

  function openCustomPicker() {
    setCustomPickerOpen(true)
  }

  const today = todayYmd()
  const thisMonthFrom = startOfMonthYmd(today)
  const lastMonthEnd = addDaysYmd(thisMonthFrom, -1)
  const lastMonthFrom = startOfMonthYmd(lastMonthEnd)
  // Previous calendar week (Mon–Sun) in business dates.
  const jsDay = new Date(`${today}T12:00:00+06:00`).getDay()
  const daysSinceMonday = (jsDay + 6) % 7
  const thisMonday = addDaysYmd(today, -daysSinceMonday)
  const lastWeekFrom = addDaysYmd(thisMonday, -7)
  const lastWeekTo = addDaysYmd(thisMonday, -1)

  const presets: Array<{ id: string; label: string; from: string; to: string }> = [
    { id: 'today', label: 'Today', from: today, to: today },
    { id: 'lastWeek', label: 'Last Week', from: lastWeekFrom, to: lastWeekTo },
    { id: 'lastMonth', label: 'Last Month', from: lastMonthFrom, to: lastMonthEnd },
  ]

  const activePresetId =
    presets.find((p) => dateFrom === p.from && dateTo === p.to)?.id ??
    (dateFrom || dateTo ? 'custom' : 'today')

  const showCustomDateFields = customPickerOpen || activePresetId === 'custom'

  const periodChipLabel =
    activePresetId === 'today' || (!dateFrom && !dateTo)
      ? `Today, ${formatDisplayYmd(today)}`
      : activePresetId === 'custom'
        ? periodLabel
        : presets.find((p) => p.id === activePresetId)?.label ?? periodLabel

  if (!profile) {
    return (
      <p className="p-4 text-sm text-slate-500">
        Sign in to load live dashboard metrics from Supabase.
      </p>
    )
  }

  const primaryKpis = data ? (
    <>
      <DashboardKpiCard
        size="primary"
        title={salesTitle}
        value={data.kpis.todaySales}
        tone="rose"
        trend={meaningfulTrend(data.kpis.trends.sales, data.kpis.todaySales)}
        sparkline={salesSpark}
        to={`/sales${filterSuffix}`}
      />
      <DashboardKpiCard
        size="primary"
        title={collectionTitle}
        value={data.kpis.todayCollection}
        tone="green"
        trend={meaningfulTrend(data.kpis.trends.collection, data.kpis.todayCollection)}
        sparkline={collectionSpark}
        to={`/sales/collections${filterSuffix}`}
      />
      <DashboardKpiCard
        size="primary"
        title={expensesTitle}
        value={data.kpis.todayExpenses}
        tone="amber"
        trend={meaningfulTrend(data.kpis.trends.expenses, data.kpis.todayExpenses)}
        to={`/accounts/expenses${filterSuffix}`}
      />
      <DashboardKpiCard
        size="primary"
        title={profitTitle}
        value={data.kpis.profitToday ?? 0}
        tone="blue"
        trend={meaningfulTrend(data.kpis.trends.profit, data.kpis.profitToday ?? 0)}
        to={`/reports/profit${filterSuffix}`}
      />
    </>
  ) : null

  const secondaryKpis = data ? (
    <>
      <DashboardKpiCard
        title="Customer Due"
        value={data.kpis.customerDue}
        tone="violet"
        trendLabel={data.kpis.dueScope === 'branch' ? 'branch balance' : 'org balance'}
        to={`/customers?due=1${filterSuffix ? `&${filterSuffix.slice(1)}` : ''}`}
      />
      <DashboardKpiCard
        title="Supplier Due"
        value={data.kpis.supplierDue}
        tone="slate"
        trendLabel={data.kpis.dueScope === 'branch' ? 'branch balance' : 'org balance'}
        to={`/suppliers?due=1${filterSuffix ? `&${filterSuffix.slice(1)}` : ''}`}
      />
      {(data.kpis.customerAdvance ?? 0) > 0 ? (
        <DashboardKpiCard
          title="Customer Advance"
          value={data.kpis.customerAdvance ?? 0}
          tone="green"
          trendLabel="credit balance"
          to={`/customers${filterSuffix}`}
        />
      ) : null}
      {(data.kpis.supplierAdvance ?? 0) > 0 ? (
        <DashboardKpiCard
          title="Supplier Advance"
          value={data.kpis.supplierAdvance ?? 0}
          tone="green"
          trendLabel="debit balance"
          to={`/suppliers${filterSuffix}`}
        />
      ) : null}
      <DashboardKpiCard
        title="Low Stock"
        value={data.kpis.lowStockCount}
        tone="amber"
        valueAsCount
        trendLabel="current"
        to={`/inventory/low-stock${filterSuffix}`}
      />
      <DashboardKpiCard
        title="Online Orders"
        value={data.kpis.onlineOrders ?? 0}
        tone="violet"
        valueAsCount
        trendLabel="in range"
        to={`/sales/online-orders${filterSuffix}`}
      />
      <DashboardKpiCard
        title="Returns"
        value={data.kpis.returnsToday ?? 0}
        tone="rose"
        valueAsCount
        trendLabel="in range"
        to={`/sales/returns${filterSuffix}`}
      />
      <DashboardKpiCard
        title="Total Products"
        value={data.kpis.totalProducts ?? 0}
        tone="amber"
        valueAsCount
        trendLabel="active catalog"
        to={`/products${filterSuffix}`}
      />
    </>
  ) : null

  return (
    <div className="mx-auto max-w-[1366px] space-y-4 pb-6 [--dash-pink:#E11D48]">
      {/* Mobile period chip — branch scope is header BranchSwitcher only */}
      <div className="lg:hidden">
        <div className="flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 shadow-sm">
          <Calendar className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
          <span className="truncate">{periodChipLabel}</span>
        </div>
      </div>

      {/* Overview + single-row date bar: Today | Last Week | Last Month | Custom */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-lg font-semibold text-[var(--color-foreground,#30202A)] sm:text-xl">
          Overview
        </h1>
        <div className="flex max-w-full items-center gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              className={cn(
                'h-9 shrink-0 rounded-lg border px-3 text-xs font-semibold transition',
                activePresetId === p.id && !customPickerOpen
                  ? 'border-[var(--color-primary,#4B1022)] bg-[var(--color-primary,#4B1022)] text-white shadow-sm'
                  : 'border-[var(--color-border,#EEDCE2)] bg-white text-[var(--color-secondary,#735C66)] hover:border-[var(--color-primary,#4B1022)]/40',
              )}
              onClick={() => applyPreset(p.from, p.to)}
            >
              {p.label}
            </button>
          ))}
          <button
            type="button"
            className={cn(
              'inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border px-3 text-xs font-semibold transition',
              showCustomDateFields
                ? 'border-[var(--color-primary,#4B1022)] bg-[var(--color-primary,#4B1022)] text-white shadow-sm'
                : 'border-[var(--color-border,#EEDCE2)] bg-white text-[var(--color-secondary,#735C66)] hover:border-[var(--color-primary,#4B1022)]/40',
            )}
            onClick={openCustomPicker}
            aria-expanded={showCustomDateFields}
            aria-controls="dashboard-custom-dates"
          >
            <Calendar className="h-3 w-3" aria-hidden />
            Custom
          </button>
        </div>

        {showCustomDateFields ? (
          <div
            id="dashboard-custom-dates"
            className="flex flex-wrap items-center gap-1.5"
          >
            <AppDateField
              value={dateFrom ?? ''}
              onChange={(v) => onDateChange('date_from', v)}
              aria-label="Dashboard date from"
            />
            <span className="text-[11px] text-slate-400">→</span>
            <AppDateField
              value={dateTo ?? ''}
              onChange={(v) => onDateChange('date_to', v)}
              aria-label="Dashboard date to"
            />
          </div>
        ) : null}
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          Failed to load dashboard metrics.{' '}
          <button type="button" className="font-semibold underline" onClick={() => void refetch()}>
            Retry
          </button>
        </div>
      ) : null}

      {isLoading ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-[88px] rounded-2xl" />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-[72px] rounded-2xl" />
            ))}
          </div>
        </div>
      ) : null}

      {data ? (
        <>
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3 [&>*]:min-w-0">
            {primaryKpis}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6 [&>*]:min-w-0">
            {secondaryKpis}
          </div>

          {/* Mid row: Quick Actions (left) + Sales & Collection (right) — height-matched, no stretch gap */}
          <div className="grid items-start gap-3 lg:grid-cols-12">
            <div className="order-2 min-w-0 lg:order-1 lg:col-span-4">
              <QuickActions />
            </div>
            <div className="order-1 min-w-0 lg:order-2 lg:col-span-8">
              <ChartBlock>
                <SalesOverviewChart
                  data={data.salesOverview}
                  error={Boolean(error)}
                  onRetry={() => void refetch()}
                />
              </ChartBlock>
            </div>
          </div>

          {/* Mobile compact link rows */}
          <div className="space-y-2 lg:hidden">
            <RecentSalesTable sales={data.recentActivity} compact />
            <LowStockCard products={data.lowStockProducts} compact />
            <ChartBlock>
              <SalesByCategoryChart
                data={data.salesByCategory}
                total={data.categoryTotal || data.kpis.todaySales}
              />
            </ChartBlock>
          </div>

          {/* Lower three sections — equal fixed columns on desktop */}
          <div className="hidden lg:grid lg:grid-cols-3 lg:gap-3">
            <div className="min-w-0 w-full">
              <RecentSalesTable sales={data.recentActivity} />
            </div>
            <div className="min-w-0 w-full">
              <LowStockCard products={data.lowStockProducts} />
            </div>
            <div className="min-w-0 w-full">
              <ChartBlock>
                <SalesByCategoryChart
                  data={data.salesByCategory}
                  total={data.categoryTotal || data.kpis.todaySales}
                />
              </ChartBlock>
            </div>
          </div>
        </>
      ) : null}
    </div>
  )
}
