# Final migration status — AmarSolution → Mahi ERP

**Org:** `aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa`  
**Target:** `vahqinuminrcjpussimn`  
**Mode:** B (historical sales/returns/purchases as reporting rows; no stock/FT replay)  
**Final status:** `OPERATIONAL READY — HISTORICAL LIMITATIONS DOCUMENTED`  
(prior label `DATA MIGRATION VERIFIED — FINANCIAL HISTORY INCOMPLETE` remains accurate for FT/cashbook scope)

## Live target counts (post idempotency)

| Entity | Count |
| --- | ---: |
| products | 3,578 |
| product_variants | 3,578 |
| product_images | 1,540 |
| customers | 34,145 |
| suppliers | 177 |
| sales (`AMAR-S-*`) | 22,907 |
| sale_items | 39,469 |
| sale_returns (`AMAR-R-*`) | 7,286 |
| sale_return_items | 11,428 |
| purchases (`AMAR-P-*`) | 2,394 |
| financial_transactions | 0 |

## Source identity union (sales)

| Metric | Value |
| --- | ---: |
| Original unique sales (A) | 15,684 |
| Recovered unique sales (B) | 7,223 |
| Overlap (C) | 0 |
| Expected unique | 22,907 |
| Target mapped | 22,907 |

HQ sales = 276 original + 7,223 recovered = 7,499 (explained; not a branch invent).

## Returns

| Metric | Value |
| --- | ---: |
| Source returns | 7,286 |
| Target linked returns | 7,286 |
| Unlinked | 0 |
| Cross-branch selling≠processing | 0 |

## Purchases

| Metric | Value |
| --- | ---: |
| Source exported | 2,394 |
| Target imported | 2,394 |
| Blocked (missing supplier master) | 0 |

Purchase **line items** unavailable from source detail API (`PARTIAL_DETAIL_AVAILABLE` headers only).

## Idempotency

Second controlled run of recovered sales + returns + purchases produced **zero** business-count deltas. See `IDEMPOTENCY_PROOF.md`.

## Remaining blockers

See `REMAINING_BLOCKERS.md` (stock APIs 404, FT/cashbook blocked, purchase lines missing, ~2.3k sales with incomplete line coverage vs source barcodes, opening stock not auto-posted).
