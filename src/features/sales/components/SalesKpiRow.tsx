import { DashboardKpiCard } from '@/features/dashboard/components/DashboardKpiCard'

interface SalesKpiRowProps {
  todaySales: number
  todayTrend: number
  monthSales: number
  collections: number
  outstandingDue: number
  returns: number
  averageOrderValue: number
}

export function SalesKpiRow(props: SalesKpiRowProps) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6 [&>*]:min-w-0">
      <DashboardKpiCard
        title="Today's Sales"
        value={props.todaySales}
        tone="rose"
        trend={props.todayTrend}
        trendLabel="vs yesterday"
      />
      <DashboardKpiCard
        title="This Month Sales"
        value={props.monthSales}
        tone="blue"
        trend={0}
        trendLabel="this month"
      />
      <DashboardKpiCard
        title="Collections"
        value={props.collections}
        tone="green"
        trend={0}
        trendLabel="collected"
      />
      <DashboardKpiCard
        title="Outstanding Due"
        value={props.outstandingDue}
        tone="amber"
        trend={0}
        trendLabel="receivable"
      />
      <DashboardKpiCard
        title="Returns"
        value={props.returns}
        tone="slate"
        trend={0}
        trendLabel="this month"
      />
      <DashboardKpiCard
        title="Average Order Value"
        value={props.averageOrderValue}
        tone="blue"
        trend={0}
        trendLabel="AOV"
      />
    </div>
  )
}
