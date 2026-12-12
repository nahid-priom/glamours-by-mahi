# Before / After Benchmark

Environment: `vahqinuminrcjpussimn` · org `aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa`

## Structural wins (verified in code)

| Path | Before | After |
|------|--------|-------|
| Dashboard RPC miss | Unbounded customer/supplier due + sales scans | Error + retry (no fallback scan) |
| Sales report | All completed sales in range → JS | `get_sales_report_page` + summary RPC |
| Product performance | All `sale_items` in range | `get_product_performance_report` (limit 200) |
| Party due reports | All overdue parties | Paginated `get_party_due_report` |
| Inventory report totals | All balance rows | `get_inventory_balance_totals` |
| P&L | Sale-id + sale_items fan-out fallback | Prefer `get_profit_loss_report`; no item fan-out |
| Category sidebar counts | Full product table paging | `get_category_product_counts` |
| POS images | Per-row signed URL | Batched unique paths |
| POS search | Client filter on loaded pages | Server `ilike` + debounce 300ms |
| Branch switch | invalidateQueries flood | `removeQueries` (no stale flash) |

## Index build timings (CONCURRENTLY)

| Index | ~ms |
|-------|----:|
| idx_sales_org_status_completed_at | 2231 |
| idx_customers_org_due_desc | 2888 |
| idx_customer_ledger_org_entry_type | 8360 |
| idx_customers_name_trgm | 1959 |

## Integrity snapshot (unchanged by optimization)

Workload counts at engagement start remain authoritative; no business rows mutated by this work.
