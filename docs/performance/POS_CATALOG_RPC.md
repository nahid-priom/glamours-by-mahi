# POS Catalog RPC

**RPC:** `get_pos_catalog_page(p_branch_id, p_search, p_category_id, p_cursor, p_limit)`  
**Migration:** `supabase/migrations/20261213000012_dashboard_slim_and_pos_catalog.sql`  
**Client:** [pos.repository.ts](../../src/features/pos/repositories/pos.repository.ts) `listPosCatalogue`

## Behavior

- Auth: `pos.create` or `products.read` + `user_has_branch_access(branch)`.
- Saleable location stock only (`location_type = 'saleable'`).
- Returns in-stock variants only (`available > 0`).
- Price via `resolve_effective_price` (authoritative branch pricing).
- Thumbnail **storage path** only; client batches signed URL resolution.
- Cursor pagination on `sku`; limit capped at 48.
- Exact barcode scanning still uses `pos_lookup_variant_by_barcode` (immediate, no debounce).
- Checkout authority remains `complete_pos_sale` (catalog is discovery only).

## Before / after request shape

| Step | Before | After |
| --- | --- | --- |
| Locations | PostgREST `stock_locations` | Inside RPC |
| Prices | `loadBranchPriceIndex` round-trip | `resolve_effective_price` in RPC |
| Variants + nested stock/images | Large PostgREST select + client OOS loop (up to 8 fetches) | Single RPC page |
| Images | Batched signed URLs | Batched signed URLs (paths from RPC) |

## Timing targets (engineering)

| Operation | Target p95 |
| --- | ---: |
| Exact barcode DB/RPC | ≤ 100ms |
| Catalog search page | ≤ 500ms |

Capture authenticated Network timings after deploy; staging load suite remains NOT RUN without clone.
