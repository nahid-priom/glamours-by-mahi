-- Document indexes created via CREATE INDEX CONCURRENTLY on live DB.
-- Safe to re-run: IF NOT EXISTS. Do not wrap CONCURRENTLY in a transaction.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS idx_sales_org_status_completed_at
  ON public.sales (organization_id, completed_at DESC)
  WHERE deleted_at IS NULL AND status = 'completed';

CREATE INDEX IF NOT EXISTS idx_sales_org_branch_status_completed_at
  ON public.sales (organization_id, branch_id, completed_at DESC)
  WHERE deleted_at IS NULL AND status = 'completed';

CREATE INDEX IF NOT EXISTS idx_customers_org_due_desc
  ON public.customers (organization_id, current_due DESC)
  WHERE deleted_at IS NULL AND current_due > 0;

CREATE INDEX IF NOT EXISTS idx_suppliers_org_due_desc
  ON public.suppliers (organization_id, current_due DESC)
  WHERE deleted_at IS NULL AND current_due > 0;

CREATE INDEX IF NOT EXISTS idx_sale_items_org_sale
  ON public.sale_items (organization_id, sale_id)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_customer_ledger_org_entry_type
  ON public.customer_ledger (organization_id, entry_type)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_sales_invoice_no_trgm
  ON public.sales USING gin (invoice_no gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_customers_name_trgm
  ON public.customers USING gin (name gin_trgm_ops);
