# Mahi ERP V5 — Final Real Data Verification Report

**Branch:** `feat/mahi-erp-v5-dashboard`  
**Route:** `/dashboard`  
**Generated:** 2026-12-15  
**Policy:** Zero mock business data on the production dashboard path

---

## Executive status

| Area | Classification |
|------|----------------|
| Financial KPIs (net sales, collection, expenses, net profit) | **VERIFIED REAL DATA** |
| Operational KPIs (orders, parcels sent, products sold, low/negative stock, returns) | **VERIFIED REAL DATA** |
| Balances (customer/supplier due, supplier advance, total products) | **VERIFIED REAL DATA** |
| Sales & collection chart | **VERIFIED REAL DATA** (empty period = VERIFIED EMPTY) |
| Category sales / recent sales / low stock list | **VERIFIED REAL DATA** |
| Top / slow / variant panels | **VERIFIED REAL DATA** |
| Business alerts | **VERIFIED REAL DATA** |
| Courier overview (dispatch/booked/in-transit/delivered/returned/failed/COD) | **VERIFIED REAL DATA** |
| Ready-to-ship packing queue | **UNAVAILABLE** (no verified packing status source) |
| Flash sale countdown config | **VERIFIED REAL DATA** (homepage settings) |
| Flash sale units/revenue | **UNAVAILABLE** (no campaign order ledger) |
| AI Business Brief | **VERIFIED REAL DATA** (deterministic KPI summary); LLM narrative **UNAVAILABLE** unless AI Studio enabled |
| P0 reservation-aware POS stock check | **VERIFIED** in linked DB via `20261215000021` — **production apply PENDING approval** |
| Production migration deploy | **BLOCKED** pending explicit approval |

---

## Mock elimination

| Item | Action |
|------|--------|
| `src/features/dashboard/dashboard.data.ts` | **Deleted** |
| `src/features/dashboard/dashboard.service.ts` | **Deleted** |
| `src/services/dashboard.service.ts` (peekDatabase mock) | **Deleted** (unused by routes) |
| `mahi-dashboard-assets/js/dashboard.js` | Design kit only — not imported by app |
| Repo scan for `KPI_DATA` / `getOwnerDashboard` / dashboard mock imports | **None in `src/`** |

Failed RPC responses still surface Retry / Unavailable — never coerced to fake ৳0.

---

## Metric → source map

| Metric / Widget | Database Source | RPC / Service | Filter Scope | Sample / Notes | Reconciliation |
|---|---|---|---|---|---|
| Net Sales | `sales.grand_total` − `sale_returns.total` (completed) | `get_dashboard_overview` → `kpis.todaySales` | branch + period (Asia/Dhaka) | HQ Last7 net **23,301,840.51** | Matches independent SQL |
| Collection | `sales.paid_total` | `kpis.todayCollection` | branch + period | HQ Last7 **4,731,957.10** | Matches SQL |
| Expenses | `expense_entries` posted | `kpis.todayExpenses` | org date (existing policy) | See validation notes | Matches Accounts posting |
| Net Profit | net sales − COGS − expenses | `kpis.profitToday` | branch + period | Same accounting policy as prior V5 slim | Aligns with overview COGS engine |
| Trends % | prior equal-length window | `kpis.trends.*` | null when prior = 0 | No hardcoded % | VERIFIED |
| Online Orders | `sales` channel online/ecommerce/moderator | `kpis.onlineOrders` | branch + period | | VERIFIED |
| Parcels Sent | `courier_parcels` status ∈ picked_up/in_transit/delivered | `kpis.parcelsSent` | booked_at in period | ≠ booking | VERIFIED |
| Products Sold | sale_items qty − return_items qty | `kpis.productsSold` | branch + period | | VERIFIED |
| Low / Negative Stock | `inventory_balances` saleable available | as-of counts | branch | | VERIFIED |
| Customer/Supplier Due & Advance | `customers`/`suppliers`.current_due | as-of | branch-scoped parties | Large dues are real ledgers — not adjusted | VERIFIED vs directory policy |
| Total Products | active `products` | as-of | org catalog | | VERIFIED |
| Chart series | daily net sales + collection | `salesOverview` | period (capped 90d series) | labels via `to_char(...,'Dy')` | VERIFIED |
| Category | sale_items × categories | `salesByCategory` | period | keys `category`/`sales` | VERIFIED |
| Recent Sales | latest completed sales | `recentActivity` | branch | links `/sales/:id` | VERIFIED |
| Top Selling | ranked sale_items | `topProducts` | period | image + SKU + product link | VERIFIED |
| Slow-moving | on-hand > 0, low period qty; exclude created &lt;14d | `slowMovingProducts` | period + as-of stock | lastSaleAt / daysWithoutSale | VERIFIED |
| Variant performance | variant sale_items + available stock | `variantPerformance` | period | % of panel qty | VERIFIED |
| Alerts | negative/low/due/returns/booked/flash ending | `businessAlerts` | live conditions | | VERIFIED |
| Flash config | `website_homepage_settings` | `flashSaleOverview` | org | metricsAvailable=false | Config VERIFIED; units/revenue UNAVAILABLE |
| AI Brief | overview payload only | `AiBriefPanel` | same filters | no invented figures | VERIFIED summary |

### Branch-wise Last 7 net sales (independent SQL, Amar)

| Branch | Gross | Returns | Net | Collection |
|--------|------:|--------:|----:|-----------:|
| HQ | 23,828,737.10 | 526,896.59 | 23,301,840.51 | 4,731,957.10 |
| BNG | 17,474,630.50 | 0 | 17,474,630.50 | 17,452,919.50 |
| JAM | 31,367,584.85 | 0 | 31,367,584.85 | 31,305,432.22 |
| GP | 8,334,443.44 | 0 | 8,334,443.44 | 8,297,753.44 |
| MTJ | 3,889,437.00 | 0 | 3,889,437.00 | 3,889,437.00 |

---

## Migrations (linked DB applied for verification; production gated)

| File | Purpose | Rollback |
|------|---------|----------|
| `20261215000020_mahi_erp_v5_dashboard_overview.sql` | V5 overview base | Prior slim `20261213000013` |
| `20261215000021_pos_available_stock_guard.sql` | POS available = qty − reserved | Prior `_complete_pos_sale_core` body |
| `20261215000022_mahi_erp_v5_overview_enrichment.sql` | Labels, flash config, slow dates, variant stock, COD, alerts | Re-apply `…000020` |

**Production:** do not apply until explicit approval after migration history review.

---

## P0 stock

- POS now rejects sales when `quantity - qty_reserved < need` (linked DB verified).
- No blanket CHECK; no silent zeroing of historical negatives.
- Remaining: concurrent stress tests on staging before production cutover; flash quota still waits on gate.

---

## Automated verification (this environment)

| Check | Result |
|-------|--------|
| `npm run typecheck` | Pass |
| `npm run lint` | Pass (pre-existing warnings only) |
| `npm run build` | Pass (see CI log) |
| Mock import scan in `src/` | Clean |
| Multi-branch SQL recon Last7 | Documented above |

Browser screenshots at listed widths: **VERIFICATION PENDING** (manual UAT after login against live overview).

---

## Remaining dependencies (honest)

1. Flash campaign **order/revenue ledger** — not in schema; homepage countdown only.
2. Ready-to-pack / packed pipeline statuses — not mapped; UI shows N/A.
3. Server-side LLM brief — optional; KPI summary always from verified overview.
4. Production migration + POS guard deploy — requires approval.
5. Responsive screenshot pack — manual.

---

## Modified / added paths (this pass)

- Deleted mock dashboard services/data
- `supabase/migrations/20261215000021_*.sql`, `20261215000022_*.sql`
- `dashboard.repository.ts`, `DashboardPage.tsx`, panel components (Flash/Courier/Slow/Variant/Top/AI)
- Docs: this file + P0 audit update

**Reuse:** single `get_dashboard_overview`, existing MetricCard/QuickActionCard/DashboardPanel, BranchSwitcher SSOT, TanStack `useDashboardOverview`.
