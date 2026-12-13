# Query Architecture

Canonical path:

`Page → Feature Hook (TanStack Query) → Feature Repository → Supabase JS → PostgREST | RPC → PostgreSQL (RLS)`

| Workload | Strategy |
|----------|----------|
| Simple CRUD / lists | PostgREST with explicit columns, filters, `.range` |
| Dashboard / reports / aggregates | PostgreSQL RPC (`SECURITY DEFINER` + permission checks) |
| POS checkout / payments / stock moves | Existing transactional RPCs (unchanged) |
| Large exports | Bounded RPC/page size; no browser full-table download |

## New report RPCs (20261213000001)

- `get_sales_report_summary`
- `get_sales_report_page`
- `get_sales_group_summary`
- `get_product_performance_report`
- `get_party_due_report`
- `get_inventory_balance_totals`
- `get_category_product_counts`
