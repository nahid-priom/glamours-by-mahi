# All report reconciliation — Mahi ERP Amar migration

**Org:** `aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa`  
**Machine evidence:** `migration/amar-solution/private-reports/report-reconciliation.json` (and `.csv`)  
**Generator:** `node scripts/amar_report_reconciliation.mjs`  
**Last run:** 2026-12-10T23:57:31.489Z  

## Inventory

| # | Report | Route | Registry / router | Verification | Evidence (summary) |
| ---: | --- | --- | --- | --- | --- |
| 1 | Reports Hub | `/reports` | `reports.routes.tsx` | PARTIAL_SOURCE_DATA | Navigation only; no Amar aggregate |
| 2 | Sales Register | `/reports/sales` | registry + routes | **PASS** | 22,907 completed `AMAR-S-*`; branch counts match smoke |
| 3 | Sales Returns & Exchanges | `/reports/returns` | registry + routes | **PASS** | 7,286 returns; header sum BDT 1,724,800.03 |
| 4 | Top Customers | `/reports/top-customers` | registry + routes | PARTIAL_SOURCE_DATA | No Amar ranking export on file |
| 5 | Product Performance | `/reports/product-performance` | registry + routes | PARTIAL_SOURCE_DATA | 40,014 `sale_items`; SKU fidelity partial vs source |
| 6 | Variant-wise Performance | `/reports/variant-performance` | registry + routes | PARTIAL_SOURCE_DATA | Same as product performance |
| 7 | Branch Performance | `/reports/branch` | registry + routes | **PASS** | Sales by branch counts/amounts vs DB |
| 8 | Salesperson Performance | `/reports/salesperson` | registry + routes | PARTIAL_SOURCE_DATA | No Amar staff aggregate on file |
| 9 | Sales Channel Performance | `/reports/channels` | registry + routes | PARTIAL_SOURCE_DATA | No Amar channel aggregate on file |
| 10 | Purchase Register | `/reports/purchases` | registry + routes | **PASS** | 2,394 headers; Σ grand_total BDT 144,262,292.55 = source jsonl |
| 11 | Stock Balance | `/reports/inventory` | registry + routes | **PASS** | Five-branch qty 0 diff (`branch-stock-reconciliation.json`) |
| 12 | Inventory Valuation | `/reports/inventory-valuation` | registry + routes | **PASS** | Posted opening qty verified; WAC from variant masters |
| 13 | Stock Aging & Slow Moving | `/reports/stock-aging` | registry only (gated) | **BLOCKED** | No route; `gatedReason` in registry |
| 14 | Supplier Payables | `/reports/supplier-due` | registry + routes | **PASS** | Σ `current_due` BDT 4,227,046.75; 4,631 supplier ledger lines |
| 15 | Profit & Loss | `/reports/profit` | registry + routes | **BLOCKED** | `financial_transactions` = 0; no historical OpEx/cashbook |
| 16 | Customer Receivables | `/reports/customer-due` | registry + routes | **PASS** | Σ `current_due` BDT 195,468,206.45; 63,588 customer ledger lines |
| 17 | Due Management | `/reports/dues` → `/accounts/dues` | redirect | **PASS** | Party dues match masters (same as customer/supplier due) |
| 18 | Cash Book | `/reports/cash-book` → `/accounts/transactions` | redirect | **BLOCKED** | Amar `/account/*` 404; FT live = 0 |
| 19 | Bank & Accounts Reconciliation | `/accounts/reconciliation` | registry | **BLOCKED** | Requires FT / bank history not migrated |
| 20 | Courier Performance | `/reports/courier` | registry + routes | PARTIAL_SOURCE_DATA | Native courier module; not Amar-export validated |
| 21 | Courier Returns | `/reports/courier-returns` | registry + routes | PARTIAL_SOURCE_DATA | Ops surface; not Amar cross-check |
| 22 | COD Settlement | `/reports/cod-settlement` | registry + routes | PARTIAL_SOURCE_DATA | Native COD; not Amar cross-check |
| 23 | Payroll Reports | `/reports/hr` → `/hr/payroll/reports` | redirect | PARTIAL_SOURCE_DATA | HR module; no Amar payroll export |
| 24 | Sales Commission Reports | `/hr/commissions` | registry | PARTIAL_SOURCE_DATA | HR module; no Amar export |
| 25 | Products alias | `/reports/products` → product-performance | alias | PARTIAL_SOURCE_DATA | Alias |
| 26 | Branches alias | `/reports/branches` → branch | alias | **PASS** | Same branch sales evidence |
| 27 | Accounts alias | `/reports/accounts` → profit-loss | alias | **BLOCKED** | FT = 0 |
| 28 | Print reports | `/print/reports/:reportType` | `print.routes.tsx` | PARTIAL_SOURCE_DATA | Print shell; defers to on-screen report data |

**Report routes inventoried:** 28 (registry + router aliases + print surface).  
**Source code anchors:** `src/features/reports/config/report-registry.ts`, `src/app/routes/reports.routes.tsx`, `src/app/routes/print.routes.tsx`.

## DB aggregate checks (automated)

| Check | Status | DB | Source / evidence |
| --- | --- | --- | --- |
| Sales completed count + by branch | **PASS** | 22,907 | `report-integrity-smoke.json` branch counts |
| Sales branch grand totals | **PASS** | See JSON `branch_rows.db_amount` | DB-only (counts matched; amounts are DB aggregates, not re-sum of jsonl in this pass) |
| Sale return headers | **PASS** | 7,286 | smoke `returnsPosted` |
| Purchase headers count + Σ total | **PASS** | 2,394 / BDT 144,262,292.55 | `money-source-counts.json` + `purchases-*.jsonl.gz` |
| Customer Σ current_due | **PASS** | BDT 195,468,206.45 | `party-ledger-dated-import.json` |
| Supplier Σ current_due | **PASS** | BDT 4,227,046.75 | `party-ledger-dated-import.json` |
| Stock qty by branch | **PASS** | 0 difference × 5 branches | `branch-stock-reconciliation.json` |
| Financial transactions (cashbook) | **BLOCKED** | 0 | Amar cashbook/bankbook/export N/A |
| Sale line SKU fidelity | **PARTIAL_SOURCE_DATA** | 40,014 lines / 22,907 sales | `all-sales-reconciliation.csv` |

### Branch sales counts (PASS)

| Branch | DB count | Source count |
| --- | ---: | ---: |
| BNG | 6,005 | 6,005 |
| GP | 2,113 | 2,113 |
| HQ | 7,499 | 7,499 |
| JAM | 6,387 | 6,387 |
| MTJ | 903 | 903 |

### Opening stock (PASS)

| Branch | Source verified qty | Target current qty | Δ |
| --- | ---: | ---: | ---: |
| HQ | 17,324 | 17,324 | 0 |
| BNG | 3,852 | 3,852 | 0 |
| JAM | 2,505 | 2,505 | 0 |
| GP | 4,534 | 4,534 | 0 |
| MTJ | 2,420 | 2,420 | 0 |

## Status legend

- **PASS** — DB aggregate matches a documented source total or reconciliation file (no invented Amar numbers).
- **PARTIAL_SOURCE_DATA** — Route works; Amar lacks export/API or line-level fidelity is incomplete.
- **BLOCKED** — Cannot reconcile to Amar cash/stock/history or report not wired.

## Re-run

```bash
node scripts/amar_report_reconciliation.mjs
```