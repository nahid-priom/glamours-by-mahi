# Mutation Invalidation Matrix

| Mutation | Invalidates |
|----------|-------------|
| Sale completion | sales, sales-kpis, inventory*, accounts, dashboard, customer (if any), pos accounts |
| Customer collection | sales, accounts, dashboard, customer ledger/detail |
| Supplier payment | purchases, accounts, dashboard, supplier ledger/detail |
| Stock adjust/transfer | inventory* keys, products, pos-products, dashboard |
| Branch switch | removeQueries on branch-scoped prefixes (not global invalidate) |

Helpers: `src/lib/mutations/party-finance-cache.ts`, `dashboard-cache.ts`, `invalidate-inventory-queries.ts`.
