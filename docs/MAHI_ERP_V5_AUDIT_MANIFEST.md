# Mahi ERP V5 — Audit Manifest

**Branch:** `feat/mahi-erp-v5-dashboard`  
**Target route:** `/dashboard`  
**Design source:** `mahi-dashboard-assets/` (reference only — not production data)

## Asset → source mapping

| Asset / concept | Production path |
|-----------------|-----------------|
| Dashboard page | `src/features/dashboard/DashboardPage.tsx` |
| Overview RPC | `get_dashboard_overview` → `dashboard.repository.ts` |
| Branch SSOT | `BranchSwitcher` + `auth-session` Amar HQ / Showroom 01–04 |
| Tokens | Map into `--dash-*` in `src/index.css` (scoped) |
| Icons | Lucide (reuse); kit SVGs in `mahi-dashboard-assets/icons/` optional |
| Quick actions | Unified `dashboard-quick-actions.ts` |
| Charts | `SalesOverviewChart`, `SalesByCategoryChart` |
| AI Studio | `/ai/dashboard`, `FloatingAILauncher` |
| Expense | `/accounts/expenses` |
| Parcel | `/couriers/parcels` |
| Do not ship | `mahi-dashboard-assets/js/dashboard.js`, `dashboard.data.ts` mocks |

## Overview fields

**Migration:** `supabase/migrations/20261215000020_mahi_erp_v5_dashboard_overview.sql` (extends slim V3)

Financial: net `todaySales` (gross − returns), collection, expenses, profitToday (+ trends); also grossSales/returnAmount  
Balances (as-of): customerDue, supplierDue, advances, totalProducts  
Ops: onlineOrders, parcelsSent, productsSold, lowStockCount, negativeStockCount, returnsToday  
Panels: topProducts, slowMovingProducts, variantPerformance, businessAlerts, orderStatuses, flashSaleOverview (unavailable if no tables)  
Charts: salesOverview, salesByCategory (mapper keys fixed), recentActivity, lowStockProducts (mapper keys fixed)

## Blockers / notes

- Extended overview + enrichment migrations restore panels (no duplicate RPCs).
- Net sales must subtract returns; parcels = dispatch ≠ booking.
- Negative stock = as-of available &lt; 0; never fake green zero before load.
- P0: POS available-stock guard migration written (`…000021`); linked DB verified; production apply gated.
- Flash units/revenue UNAVAILABLE (homepage countdown only). See `docs/MAHI_ERP_V5_FINAL_REAL_DATA_REPORT.md`.
- Production migrations require explicit approval before apply.
- Mock `dashboard.data.ts` / `dashboard.service.ts` deleted from production path.

## Permission keys (quick actions)

`pos.create`, `purchases.create`, `products.create`/`products.read`, `inventory.adjust`, `reports.read`, `customers.manage`/`customers.read`, accounts expense + courier perms as existing routes enforce.
