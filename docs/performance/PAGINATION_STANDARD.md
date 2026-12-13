# Pagination Standard

Defaults: `src/lib/pagination/defaults.ts`

| Module | Default page size |
|--------|------------------:|
| Customers / suppliers | 25 |
| Product list / grid | 30 / 24 |
| POS catalogue | 24–30 |
| Sales / purchases / returns | 50 |
| Inventory / ledgers / reports | 50 |

Prefer server `.range` / RPC page params. Prefer `hasMore` over exact counts on every request; money totals stay exact via separate summary RPCs.
