# Customer + stock merge from `amarsolution_migration_data`

**Generated:** 2026-12-11  
**Org:** `aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa`  
**Policy:** Package **merged customer profiles = final customer set**.

## Customers (FINAL)

| Metric | Value |
| --- | ---: |
| Source profiles | **39,104** |
| Live active / final-tagged | **39,104** |
| Inserted (new) | 103 |
| Updated | 39,001 |
| Ledger lines superseded | 63,588 |
| Ledger lines from package | **156,409** |
| Due vs ledger mismatches | **0** |
| Active `current_due` sum | 195,777,272.45 |
| Active `current_advance` sum | 295,621.25 |

Scripts: `scripts/merge_amar_migration_customers.mjs`  
Evidence: `migration/amar-solution/private-reports/customer-master-merge-summary.json`

## Stock sync

Per-branch Amar `/products-all` stock_qty re-exported and delta-synced to saleable `inventory_balances`.

| Branch | Live qty |
| --- | ---: |
| HQ | 17,323 |
| BNG | 3,824 |
| JAM | 2,496 |
| GP | 4,533 |
| MTJ | 2,401 |
| **Total** | **30,577** |

| Check | Value |
| --- | ---: |
| Live vs products-all source | **0 diff** |
| Adjustments applied | 49 |
| Unmatched barcodes | 1 (JAM) |
| Package Branchwise XLSX qty | 29,288 (single-report aggregate; not 5-branch sum) |

Scripts: `scripts/sync_amar_migration_stock.mjs`  
Evidence: `migration/amar-solution/private-reports/stock-sync-20261211.json`

### Note on Branchwise XLSX

`BranchwiseProductStockReport_*.xlsx` in the package is a single-sheet aggregate (qty 29,288) and does **not** equal the sum of five branch `products-all` catalogs. Operational sync uses the same per-branch `products-all` method as Mode B opening stock, refreshed live from Amar on 2026-12-11.
