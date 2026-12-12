# Target database schema notes (Amar V3)

## Identity keys used

| Entity | Target identity |
| --- | --- |
| Customer | `customers.barcode = AMAR-C-{id}` |
| Supplier | `suppliers.barcode = AMAR-S-{id}` |
| Sale | `sales.client_txn_key = AMAR-S-{id}` |
| Sale return | `sale_returns.client_txn_key = AMAR-R-{id}` / `return_no = AMAR-R-{id}` |
| Mapping table | `public.migration_id_map` |

## Support tables added

Migration `20261211000003_amar_migration_support.sql`:

- `migration_runs`
- `migration_id_map`
- `migration_checkpoints`
- `migration_errors`

## Mode B posting rule

Historical Amar sales/returns are inserted as completed documents **without** `approve_sales_return` / purchase RPCs, so inventory and financial_transactions are not double-posted from history.
