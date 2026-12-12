# Database Index Audit

Project: `vahqinuminrcjpussimn`

## Added (CREATE INDEX CONCURRENTLY on live DB + migration `20261213000002`)

| Index | Purpose |
|-------|---------|
| `idx_sales_org_status_completed_at` | Completed sales date-range aggregates |
| `idx_sales_org_branch_status_completed_at` | Branch-scoped sales reports |
| `idx_customers_org_due_desc` | Customer due report |
| `idx_suppliers_org_due_desc` | Supplier due report |
| `idx_sale_items_org_sale` | Sale item joins / COGS |
| `idx_customer_ledger_org_entry_type` | Ledger summary filters |
| `idx_sales_invoice_no_trgm` | Invoice search (`pg_trgm`) |
| `idx_customers_name_trgm` | Customer name search |

## Rollback

```sql
DROP INDEX CONCURRENTLY IF EXISTS idx_sales_org_status_completed_at;
-- (repeat for each index above)
```

Do not drop indexes that still appear in `pg_stat_user_indexes` with high scans without measuring first.
