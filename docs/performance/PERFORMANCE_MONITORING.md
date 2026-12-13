# Performance Monitoring

1. Enable/retain `pg_stat_statements` on Supabase.
2. Sample weekly: top total_time / mean_time for `get_sales_%`, `get_dashboard_%`, `get_profit_loss_%`.
3. Guardrails for developers:
   - No unbounded `.select()` on sales/customers/sale_items/inventory_balances without `.range`/aggregate/RPC.
   - No global `invalidateQueries()` without a key.
   - Dashboard must not reintroduce client fallback scans.
