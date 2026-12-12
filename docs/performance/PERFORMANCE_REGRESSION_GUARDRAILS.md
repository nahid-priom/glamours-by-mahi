# Performance Regression Guardrails

1. Reports and dashboard must use server RPCs — no unbounded PostgREST fetch-all on operational screens.
2. P&L must prefer `get_profit_loss_report`; never sale-id → sale_items fan-out.
3. POS browse uses `get_pos_catalog_page`; barcode uses `pos_lookup_variant_by_barcode`; checkout uses `complete_pos_sale`.
4. Branch switch uses `removeQueries` for branch-scoped keys; logout clears QueryClient.
5. New indexes: prefer `CREATE INDEX CONCURRENTLY`; never drop low-scan indexes without measured evidence.
6. Load tests only against staging/clone unless explicitly approved.
7. Performance work must not mutate historical sales, stock, or balances.
