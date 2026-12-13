# Report Accuracy Verification

**Project:** `vahqinuminrcjpussimn`  
**Org:** `aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa`  
**Date:** 2026-12-13

## RPC presence

| RPC | Live |
| --- | --- |
| `get_sales_report_summary` | yes |
| `get_sales_report_page` | yes |
| `get_product_performance_report` | yes |
| `get_party_due_report` | yes |
| `get_inventory_balance_totals` | yes |
| `get_profit_loss_report` | yes |

## Authoritative snapshot (service SQL, same org)

| Metric | Value |
| --- | ---: |
| Completed sales (current calendar month) | 219 |
| Month gross (`grand_total`) | 772,673.00 |
| Month paid | 771,173.00 |
| Customers with due > 0 | 33,301 |
| Customer due sum | 195,777,272.45 |
| Inventory balance rows | 3,101 |
| Inventory qty sum | 30,578 |

Authenticated RPC totals must be compared in-app under the same date/branch filters (RLS). Structural wiring confirmed in [reports.repository.ts](../../src/features/reports/repositories/reports.repository.ts).

## P&L fallback

[simple-accounting.repository.ts](../../src/features/accounting/repositories/simple-accounting.repository.ts) `getProfitLoss`:

1. Calls `get_profit_loss_report`.
2. On failure: aggregates sales/returns/income/expense only.
3. Sets `productCost = 0` — **does not** download sale_items.
4. `sumCompletedSales` returns `ids: []` so legacy `sumSaleItemsCost` cannot fan out.

## Unbounded list audit

Operational report screens use paginated RPCs. No remaining “fetch all sales/sale_items for date range” path on P&L or sales report repositories.
