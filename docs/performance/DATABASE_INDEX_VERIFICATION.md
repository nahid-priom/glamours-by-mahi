# Database Index Verification

**Project:** `vahqinuminrcjpussimn`  
**Verified:** 2026-12-12 (UTC)  
**Org:** `aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa`

## Live integrity snapshot (read-only)

| Entity | Count |
| --- | ---: |
| products | 4,087 |
| product_variants | 4,087 |
| customers | 39,105 |
| suppliers | 223 |
| sales | 22,907 |
| sales Amar (`AMAR-S-%`) | 22,907 |
| sale_items | 42,807 |
| sale_returns | 7,286 |
| purchases | 2,394 |
| financial_transactions | 0 |
| inventory_balances | 3,101 |
| inventory qty (sum) | 30,578 |
| customer due sum | 195,777,272.45 |
| supplier due sum | 4,362,775.75 |

No business rows were mutated by this verification pass.

## Eight performance indexes

| Index | valid | ready | live | idx_scan | size |
| --- | --- | --- | --- | ---: | --- |
| `idx_sales_org_status_completed_at` | yes | yes | yes | 0 | 696 kB |
| `idx_sales_org_branch_status_completed_at` | yes | yes | yes | 0 | 1000 kB |
| `idx_customers_org_due_desc` | yes | yes | yes | 0 | 1352 kB |
| `idx_suppliers_org_due_desc` | yes | yes | yes | 0 | 16 kB |
| `idx_sale_items_org_sale` | yes | yes | yes | 29,998 | 1368 kB |
| `idx_customer_ledger_org_entry_type` | yes | yes | yes | 0 | 1120 kB |
| `idx_sales_invoice_no_trgm` | yes | yes | yes | 0 | 728 kB |
| `idx_customers_name_trgm` | yes | yes | yes | 0 | 2488 kB |

- **Invalid indexes:** none (`indisvalid = false` count = 0).
- Low `idx_scan` on newly added indexes is expected until report/POS workloads accumulate; **do not drop**.
- `idx_sale_items_org_sale` already shows heavy use (joins/COGS).

## Report / dashboard RPCs present

| RPC | Present |
| --- | --- |
| `get_sales_report_summary` | yes |
| `get_sales_report_page` | yes |
| `get_product_performance_report` | yes |
| `get_party_due_report` | yes |
| `get_inventory_balance_totals` | yes |
| `get_profit_loss_report` | yes |
| `get_dashboard_overview` | yes |
| `pos_lookup_variant_by_barcode` | yes |
| `get_pos_catalog_page` | pending (this pass) |

Migration sources: `supabase/migrations/20261213000010_performance_report_rpcs.sql`, `20261213000011_performance_indexes.sql`.
