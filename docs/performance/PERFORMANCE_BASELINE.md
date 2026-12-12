# Performance Baseline

**Project:** `vahqinuminrcjpussimn`  
**Org:** `aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa`  
**Captured:** 2026-12-12  
**Architecture:** Vite + React 19 SPA + TanStack Query + Supabase JS + PostgreSQL

## Workload snapshot (live counts)

| Entity | Count |
|--------|------:|
| products | 4,087 |
| product_variants | 4,087 |
| product_images | 1,540 |
| customers | 39,105 |
| suppliers | 223 |
| sales | 22,907 |
| sale_items | 42,807 |
| sale_returns | 7,286 |
| purchases | 2,394 |
| purchase_items | 8,889 |
| inventory_balances | 3,101 |
| financial_transactions | 0 |
| expense_entries | 27 |
| income_entries | 2 |

## Extensions

- `pg_stat_statements`: enabled
- `pg_trgm`: not enabled at baseline (evaluate for search)

## Measured RPC (before optimization)

| Query | Duration | Notes |
|-------|----------|-------|
| `get_dashboard_overview` (today, all branches) | ~captured in BEFORE_AFTER | timestamptz args |

## Top pg_stat_statements themes

- Sales inserts (migration + POS) dominate total time
- PostgREST RPC wrappers (`pgrst_source`) mean ~140–3200ms depending on RPC
- Heavy RPCs with few calls (~3s mean) are priority for SQL rewrite

## Root-cause ranking

1. **P0** `reports.repository.ts` — unbounded sales / sale_items / dues / inventory totals
2. **P0** Dashboard client fallback — full customer/supplier due scans + multi salesTotals
3. **P0** Accounts `getProfitLoss` fallback — all sale IDs in range
4. **P1** POS catalogue — nested balances, full branch prices, per-row signed URLs
5. **P1** Products stock filter / category counts / inventory lowStock 2000-row hydrate
6. **P2** Broad TanStack prefix invalidation + dashboard `staleTime: 0`

## Targets

| Metric | Target |
|--------|--------|
| Dashboard API p95 | ≤ 800ms |
| Common list p95 | ≤ 500ms |
| Barcode lookup p95 | ≤ 100ms |
| Unbounded operational list fetches | 0 |
