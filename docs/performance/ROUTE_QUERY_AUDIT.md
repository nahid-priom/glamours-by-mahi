# Route Query Audit

Source: `src/app/routes/*` + feature repositories. Status at performance engagement start.

| Route group | Primary fetch | Pagination | Problem | Severity | Fix |
|-------------|---------------|------------|---------|----------|-----|
| `/dashboard` | `get_dashboard_overview` RPC; client fallback | N/A | Fallback unbounded dues/sales; staleTime 0 | P0 | Slim RPC; remove fallback; cache 30–60s |
| `/sales` | `sales_history_list` RPC | Server offset | OK | — | Keep; narrow invalidation |
| `/sales/pos` | `listPosCatalogue` infinite | Cursor | Nested balances; full prices; signed URL N+1; client search | P1 | RPC catalogue + search; batch images |
| `/customers` | directory RPCs | Server | OK | — | Tab-lazy detail |
| `/suppliers` | directory RPCs | Server | OK | — | Same |
| `/products` | list RPC + catalog | Offset | Stock filter 500 hydrate; category full scan | P1 | Server stock filter; count RPC |
| `/inventory/stock` | inventory RPCs | Server | OK-ish | — | Prefer RPCs |
| `/inventory/low-stock` | `lowStock` | Fake | Fetches 2000 then filters | P1 | `get_inventory_low_stock` |
| `/reports/*` | PostgREST fetch-all | Client | Full sales/items/dues | P0 | Report RPCs |
| `/accounts/*` | simple-accounting | Mixed | P&L + income unbounded fallbacks | P0 | Prefer P&L RPC; paginate |
| `/reports/profit` | getProfitLoss | N/A | Sale-id fan-out on fallback | P0 | Force RPC path |
