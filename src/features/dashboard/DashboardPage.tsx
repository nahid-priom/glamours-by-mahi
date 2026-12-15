import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Calendar,
  Loader2,
  Package,
  ShoppingBag,
  Truck,
  RotateCcw,
  AlertOctagon,
  Globe2,
} from 'lucide-react'
import { AppDateField } from '@/components/date-picker'
import { useAuth } from '@/features/auth/auth.context'
import { addDaysYmd, formatDisplayYmd, todayYmd } from '@/lib/datetime/bd'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { listDashboardBranches } from './repositories/dashboard.repository'
import { MetricCard } from './components/MetricCard'
import { LowStockCard } from './components/LowStockCard'
import { QuickActions } from './components/QuickActions'
import { RecentSalesTable } from './components/RecentSalesTable'
import { TopSellingProductsCard } from './components/TopSellingProductsCard'
import { CourierStatusCard } from './components/CourierStatusCard'
import { BusinessAlertsPanel } from './components/BusinessAlertsPanel'
import { SlowMovingProductsCard } from './components/SlowMovingProductsCard'
import { VariantPerformanceCard } from './components/VariantPerformanceCard'
import { FlashSaleOverviewCard } from './components/FlashSaleOverviewCard'
import { AiBriefPanel } from './components/AiBriefPanel'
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
        <div className="flex h-[220px] items-center justify-center rounded-[var(--dash-radius-card)] border border-[var(--dash-border)] bg-white">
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
  const branchesQ = useQuery({
    queryKey: ['dashboard-branches-label'],
    queryFn: listDashboardBranches,
    staleTime: 60_000,
    enabled: Boolean(profile),
  })

  const branchId = activeBranchId ?? ''
  const dateFrom = searchParams.get('date_from')
  const dateTo = searchParams.get('date_to')
  const [branchScopeReady, setBranchScopeReady] = useState(false)
  const deepLinkHandled = useRef(false)

  useEffect(() => {
    if (deepLinkHandled.current) return
    deepLinkHandled.current = true
    const urlBranch = searchParams.get('branch_id')
    if (urlBranch) {
      setActiveBranchId(urlBranch)
    }
    setBranchScopeReady(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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

  const { data, isLoading, error, refetch, isError } = useDashboardOverview(branchId)
  const [customPickerOpen, setCustomPickerOpen] = useState(false)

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
  const last7From = addDaysYmd(today, -6)
  const last30From = addDaysYmd(today, -29)

  const presets: Array<{ id: string; label: string; from: string; to: string }> = [
    { id: 'today', label: 'Today', from: today, to: today },
    { id: 'last7', label: 'Last 7', from: last7From, to: today },
    { id: 'last30', label: 'Last 30', from: last30From, to: today },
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

  const branchName =
    branchesQ.data?.find((b) => b.id === branchId)?.name ??
    (branchId ? 'Selected branch' : 'All accessible branches')

  if (!profile) {
    return (
      <p className="p-4 text-sm text-[var(--dash-muted)]">
        Sign in to load live dashboard metrics from Supabase.
      </p>
    )
  }

  const panelError = Boolean(isError)
  const retry = () => void refetch()

  return (
    <div className="dash-v5 mx-auto max-w-[var(--dash-max-content,1800px)] space-y-4 bg-[var(--dash-canvas)] pb-8 pt-1 sm:space-y-[var(--dash-gap,16px)]">
      <div className="lg:hidden">
        <div className="flex h-11 items-center gap-2 rounded-[var(--dash-radius-control)] border border-[var(--dash-border)] bg-white px-3 text-sm font-medium text-[var(--dash-text)] shadow-sm">
          <Calendar className="h-4 w-4 shrink-0 text-[var(--dash-muted)]" aria-hidden />
          <span className="truncate">{periodChipLabel}</span>
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-[var(--dash-navy)] sm:text-2xl">
            Smart Business Dashboard
          </h1>
          <p className="mt-0.5 text-sm text-[var(--dash-muted)]">
            {branchName}
            <span className="mx-1.5 text-[var(--dash-border)]">·</span>
            {periodChipLabel}
          </p>
        </div>
        <div className="flex max-w-full flex-col items-stretch gap-1.5 sm:items-end">
          <div className="flex max-w-full items-center gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {presets.map((p) => (
              <button
                key={p.id}
                type="button"
                className={cn(
                  'h-9 shrink-0 rounded-[var(--dash-radius-control)] border px-3 text-xs font-semibold transition',
                  activePresetId === p.id && !customPickerOpen
                    ? 'border-[var(--dash-brand)] bg-[var(--dash-brand)] text-white shadow-sm'
                    : 'border-[var(--dash-border)] bg-white text-[var(--dash-muted)] hover:border-[var(--dash-brand)]/40',
                )}
                onClick={() => applyPreset(p.from, p.to)}
              >
                {p.label}
              </button>
            ))}
            <button
              type="button"
              className={cn(
                'inline-flex h-9 shrink-0 items-center gap-1 rounded-[var(--dash-radius-control)] border px-3 text-xs font-semibold transition',
                showCustomDateFields
                  ? 'border-[var(--dash-brand)] bg-[var(--dash-brand)] text-white shadow-sm'
                  : 'border-[var(--dash-border)] bg-white text-[var(--dash-muted)] hover:border-[var(--dash-brand)]/40',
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
            <div id="dashboard-custom-dates" className="flex flex-wrap items-center gap-1.5">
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
      </div>

      {error ? (
        <div className="rounded-[var(--dash-radius-control)] border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          Failed to load dashboard metrics.{' '}
          <button type="button" className="font-semibold underline" onClick={retry}>
            Retry
          </button>
        </div>
      ) : null}

      {/* 1. Quick actions */}
      <QuickActions />

      {isLoading ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-[104px] rounded-[var(--dash-radius-card)]" />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-[88px] rounded-[var(--dash-radius-card)]" />
            ))}
          </div>
        </div>
      ) : null}

      {/* 2. Financial (4) — net sales */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3 [&>*]:min-w-0">
        <MetricCard
          size="financial"
          label={isSingleToday ? 'Net Sales' : `Net Sales (${periodLabel})`}
          value={data?.kpis.todaySales}
          tone="brand"
          icon={ShoppingBag}
          trend={meaningfulTrend(data?.kpis.trends.sales, data?.kpis.todaySales ?? 0)}
          loading={isLoading}
          error={panelError && !data}
          onRetry={retry}
          to={`/sales${filterSuffix}`}
          scope="Posted − returns"
        />
        <MetricCard
          size="financial"
          label={isSingleToday ? 'Collection' : `Collection (${periodLabel})`}
          value={data?.kpis.todayCollection}
          tone="green"
          trend={meaningfulTrend(data?.kpis.trends.collection, data?.kpis.todayCollection ?? 0)}
          loading={isLoading}
          error={panelError && !data}
          onRetry={retry}
          to={`/sales/collections${filterSuffix}`}
          scope="Received payments"
        />
        <MetricCard
          size="financial"
          label={isSingleToday ? 'Expenses' : `Expenses (${periodLabel})`}
          value={data?.kpis.todayExpenses}
          tone="amber"
          trend={meaningfulTrend(data?.kpis.trends.expenses, data?.kpis.todayExpenses ?? 0)}
          loading={isLoading}
          error={panelError && !data}
          onRetry={retry}
          to={`/accounts/expenses${filterSuffix}`}
        />
        <MetricCard
          size="financial"
          label={isSingleToday ? 'Net Profit' : `Net Profit (${periodLabel})`}
          value={data?.kpis.profitToday}
          tone="blue"
          trend={meaningfulTrend(data?.kpis.trends.profit, data?.kpis.profitToday ?? 0)}
          loading={isLoading}
          error={panelError && !data}
          onRetry={retry}
          to={`/reports/profit${filterSuffix}`}
        />
      </div>

      {/* 3. Operational (6) */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6 [&>*]:min-w-0">
        <MetricCard
          label="Online Orders"
          value={data?.kpis.onlineOrders}
          tone="violet"
          icon={Globe2}
          valueAsCount
          loading={isLoading}
          error={panelError && !data}
          onRetry={retry}
          to={`/sales/online-orders${filterSuffix}`}
          scope="In period"
        />
        <MetricCard
          label="Parcels Sent"
          value={data?.kpis.parcelsSent}
          tone="teal"
          icon={Truck}
          valueAsCount
          loading={isLoading}
          error={panelError && !data}
          onRetry={retry}
          to={`/couriers/parcels${filterSuffix}`}
          scope="Dispatch ≠ booking"
        />
        <MetricCard
          label="Products Sold"
          value={data?.kpis.productsSold}
          tone="blue"
          icon={Package}
          valueAsCount
          loading={isLoading}
          error={panelError && !data}
          onRetry={retry}
          to={`/reports/sales${filterSuffix}`}
          scope="Qty − returns"
        />
        <MetricCard
          label="Low Stock"
          value={data?.kpis.lowStockCount}
          tone="amber"
          valueAsCount
          loading={isLoading}
          error={panelError && !data}
          onRetry={retry}
          to={`/inventory/low-stock${filterSuffix}`}
          scope="As of now"
        />
        <MetricCard
          label="Returns"
          value={data?.kpis.returnsToday}
          tone="red"
          icon={RotateCcw}
          valueAsCount
          loading={isLoading}
          error={panelError && !data}
          onRetry={retry}
          to={`/sales/returns${filterSuffix}`}
          scope="In period"
        />
        <MetricCard
          label="Negative Stock"
          value={data?.kpis.negativeStockCount}
          tone="critical"
          icon={AlertOctagon}
          valueAsCount
          loading={isLoading}
          error={panelError && !data}
          onRetry={retry}
          to={`/inventory?status=negative_stock${branchId ? `&branch_id=${branchId}` : ''}`}
          scope="Available under 0 · as of now"
        />
      </div>

      {/* 4. Balances (4) — as of now */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 [&>*]:min-w-0">
        <MetricCard
          size="balance"
          label="Customer Due"
          value={data?.kpis.customerDue}
          tone="violet"
          loading={isLoading}
          error={panelError && !data}
          onRetry={retry}
          scope="As of now"
          to={`/customers?due=1${filterSuffix ? `&${filterSuffix.slice(1)}` : ''}`}
        />
        <MetricCard
          size="balance"
          label="Supplier Due"
          value={data?.kpis.supplierDue}
          tone="slate"
          loading={isLoading}
          error={panelError && !data}
          onRetry={retry}
          scope="As of now"
          to={`/suppliers?due=1${filterSuffix ? `&${filterSuffix.slice(1)}` : ''}`}
        />
        <MetricCard
          size="balance"
          label="Supplier Advance"
          value={data?.kpis.supplierAdvance}
          tone="green"
          loading={isLoading}
          error={panelError && !data}
          onRetry={retry}
          scope="As of now"
          to={`/suppliers${filterSuffix}`}
        />
        <MetricCard
          size="balance"
          label="Total Products"
          value={data?.kpis.totalProducts}
          tone="amber"
          valueAsCount
          loading={isLoading}
          error={panelError && !data}
          onRetry={retry}
          scope="Active catalog"
          to={`/products${filterSuffix}`}
        />
      </div>

      {/* 5. Analytics: chart + category + alerts (3/5/4 feel via grid) */}
      <div className="grid items-start gap-3 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-5">
          <ChartBlock>
            <SalesOverviewChart
              data={data?.salesOverview ?? []}
              error={panelError}
              onRetry={retry}
            />
          </ChartBlock>
        </div>
        <div className="min-w-0 lg:col-span-3">
          <ChartBlock>
            <SalesByCategoryChart
              data={data?.salesByCategory ?? []}
              total={data?.categoryTotal || data?.kpis.todaySales || 0}
            />
          </ChartBlock>
        </div>
        <div className="min-w-0 lg:col-span-4">
          <BusinessAlertsPanel
            alerts={data?.businessAlerts ?? []}
            loading={isLoading}
            error={panelError && !data}
            onRetry={retry}
            filterSuffix={filterSuffix}
          />
        </div>
      </div>

      {/* 6. Four equal panels */}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <TopSellingProductsCard
          products={data?.topProducts ?? []}
          loading={isLoading}
          error={panelError && !data}
          onRetry={retry}
          filterSuffix={filterSuffix}
        />
        <SlowMovingProductsCard
          products={data?.slowMovingProducts ?? []}
          loading={isLoading}
          error={panelError && !data}
          onRetry={retry}
          filterSuffix={filterSuffix}
        />
        <VariantPerformanceCard
          rows={data?.variantPerformance ?? []}
          loading={isLoading}
          error={panelError && !data}
          onRetry={retry}
          filterSuffix={filterSuffix}
        />
        <CourierStatusCard
          statuses={{
            pending: data?.orderStatuses.pending ?? 0,
            readyToShip: data?.orderStatuses.readyToShip ?? 0,
            courierBooked: data?.orderStatuses.courierBooked ?? 0,
            inTransit: data?.orderStatuses.inTransit ?? 0,
            deliveredToday: data?.orderStatuses.deliveredToday ?? 0,
            returnedToday: data?.orderStatuses.returnedToday ?? 0,
            failed: data?.orderStatuses.failed ?? 0,
            codPending: data?.orderStatuses.codPending ?? null,
            codReceived: data?.orderStatuses.codReceived ?? null,
            courierCharges: data?.orderStatuses.courierCharges ?? null,
            parcelsSent: data?.orderStatuses.parcelsSent ?? data?.kpis.parcelsSent ?? 0,
          }}
          loading={isLoading}
          error={panelError && !data}
          onRetry={retry}
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {data || isLoading || panelError ? (
          <FlashSaleOverviewCard
            overview={
              data?.flashSaleOverview ?? {
                available: false,
                metricsAvailable: false,
                reason: panelError ? 'Overview query failed' : 'Loading flash configuration…',
                activeCampaigns: 0,
                unitsSold: null,
                revenue: null,
              }
            }
            loading={isLoading}
            error={panelError && !data}
            onRetry={retry}
          />
        ) : null}
        <AiBriefPanel
          data={data}
          loading={isLoading}
          error={panelError && !data}
          onRetry={retry}
          periodLabel={periodLabel}
        />
      </div>

      {/* 7. Recent / Category / Low stock */}
      <div className="space-y-2 lg:hidden">
        <RecentSalesTable sales={data?.recentActivity ?? []} compact />
        <LowStockCard products={data?.lowStockProducts ?? []} compact />
      </div>

      <div className="hidden lg:grid lg:grid-cols-3 lg:gap-3">
        <div className="min-w-0 w-full">
          <RecentSalesTable sales={data?.recentActivity ?? []} />
        </div>
        <div className="min-w-0 w-full">
          <LowStockCard products={data?.lowStockProducts ?? []} />
        </div>
        <div className="min-w-0 w-full">
          <ChartBlock>
            <SalesByCategoryChart
              data={data?.salesByCategory ?? []}
              total={data?.categoryTotal || data?.kpis.todaySales || 0}
            />
          </ChartBlock>
        </div>
      </div>
    </div>
  )
}
