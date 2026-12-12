# Dashboard Optimization

## Changes

1. Removed unbounded client fallback (`sumDue` full customers/suppliers, multi-day `salesTotals`, P&L fan-out).
2. On RPC failure: throw clear error (retry UI) — no massive PostgREST download.
3. Hook freshness: `staleTime: 30_000`, `refetchOnMount: true` (was always + staleTime 0).

## RPC

`get_dashboard_overview(p_branch_id, p_date_from, p_date_to)` remains the single source for mounted KPIs/charts/recent sales/low stock.

## Still unused RPC fields

Branch/channel/attendance widgets returned by older RPC versions are not mounted on `DashboardPage` — left intact for compatibility; do not reintroduce client fallback to populate them.
