# Dashboard Final Benchmark

**RPC:** `get_dashboard_overview`  
**Project:** `vahqinuminrcjpussimn`  
**Change:** 2026-12-13 migration `20261213000012_dashboard_slim_and_pos_catalog.sql`

## What was removed from computation

Dashboard UI ([DashboardPage.tsx](../../src/features/dashboard/DashboardPage.tsx)) mounts:

- KPI cards
- `salesOverview` chart
- `salesByCategory`
- `recentActivity`
- `lowStockProducts`

The following aggregates were **no longer computed** (empty compatible defaults returned):

- `channelPerformance` / `channelTotal`
- `branchPerformance`
- `orderStatuses` (online pipeline)
- `topProducts`
- `cashFlowTrend`
- `accounts`
- `attendanceToday`

Channel / branch / attendance widgets remain available via dedicated report/HR routes.

## Size / cost

| Metric | Before | After |
| --- | ---: | ---: |
| Function definition length (chars) | ~19,590 | ~13,582 |
| Unused heavy scans removed | — | channel, orderStatuses, topProducts, branchPerformance(+nested COGS), cashFlowTrend, accounts, attendance |

## Failure behavior

Client remains fail-closed: no unbounded PostgREST fallback ([dashboard.repository.ts](../../src/features/dashboard/repositories/dashboard.repository.ts)). Retry UI preserved.

## Timing note

Authenticated single-user p95 should be captured in browser Network for `/rest/v1/rpc/get_dashboard_overview` after deploy. Structural slim verified via applied migration + definition length.
