# GGBM V3 — RLS & Performance Notes

## RLS

- Migrations `00013` / `00014` replace SECURITY DEFINER RPCs only.
- Permission gates unchanged: `dashboard.read`, `suppliers.read`, branch access checks retained.
- No public table grants widened; no new anon policies.

## Performance

| Change | Rationale |
|--------|-----------|
| `get_supplier_directory_cards` page-then-aggregate | Removes full-table correlated subqueries (timeout root cause) |
| Existing `get_pos_catalog_page` | Reused; wired `p_category_id` from client |
| Slim `get_dashboard_overview` | Reused from prior perf work; dues now branch-aware |

## Reconciliation scripts (read-only)

- `supabase/tests/sql/ggbm_v3_stock_pos_reconcile.sql`
- `supabase/tests/sql/ggbm_v3_financial_due_reconcile.sql`
