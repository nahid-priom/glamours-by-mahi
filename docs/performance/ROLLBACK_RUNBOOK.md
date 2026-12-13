# Rollback Runbook

## App

`git revert` the performance PR / commits. SPA will resume previous repository methods.

## Indexes

```sql
DROP INDEX CONCURRENTLY IF EXISTS idx_sales_org_status_completed_at;
DROP INDEX CONCURRENTLY IF EXISTS idx_sales_org_branch_status_completed_at;
DROP INDEX CONCURRENTLY IF EXISTS idx_customers_org_due_desc;
DROP INDEX CONCURRENTLY IF EXISTS idx_suppliers_org_due_desc;
DROP INDEX CONCURRENTLY IF EXISTS idx_sale_items_org_sale;
DROP INDEX CONCURRENTLY IF EXISTS idx_customer_ledger_org_entry_type;
DROP INDEX CONCURRENTLY IF EXISTS idx_sales_invoice_no_trgm;
DROP INDEX CONCURRENTLY IF EXISTS idx_customers_name_trgm;
```

## RPCs

Re-apply prior migration versions or `DROP FUNCTION` the `get_*_report*` / `get_category_product_counts` functions introduced in `20261213000001` only if rolling back before SPA revert (order: SPA first, then SQL).
