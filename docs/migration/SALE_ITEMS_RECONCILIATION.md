# Sale items reconciliation

Analysis and backfill: `node scripts/amar_reconcile_sale_items.mjs --dry-run` / `--execute`  
Reports: `migration/amar-solution/private-reports/sale-item-reconciliation.{csv,json}`

## Source vs target (2026-12-11)

| Metric | Count |
| --- | ---: |
| Source sale headers (original export) | 15,684 |
| Source sale headers (recovered `/order`) | 7,223 |
| Overlap (same Amar sale id) | 0 |
| **Unique source sale headers** | **22,907** |
| Source lines (`saleProducts`, cart only when `saleProducts` empty) | 39,704 |
| — original branch exports | 28,398 |
| — recovered carts | 11,306 |
| Target `AMAR-S-*` sales | 22,907 |
| Target Amar `sale_items` (before reconcile run) | 39,469 |
| Target Amar `sale_items` (after reconcile run) | 40,014 |

## Sale-level gaps

| Situation | Sales |
| --- | ---: |
| `item_count` == 0 | 1,182 |
| `item_count` < source line count | 2,328 |
| `item_count` == source line count | 19,233 |
| `item_count` > source line count | 1,346 |
| No matching source header | 0 |

Legacy zero-item-only backfill (`amar_backfill_sale_items.mjs`): +586 lines / 513 sales (barcode-only).

Reconcile execute (`amar_reconcile_sale_items.mjs --execute`): **+545 lines / 400 sales** with `migration_id_map` keys (`entity_type=sale_item_line`, deterministic `source_record_id` per sale line).

## Line matching (short sales only)

On sales where target `item_count` < source lines, pairing uses existing rows by `variant_id` (+ qty when available), then proposes inserts for unmatched source lines.

| Match path (resolved variant) | Lines considered |
| --- | ---: |
| Barcode → `product_variants.barcode` | 16,921 |
| Source `product_id` → `products.base_sku` `AMAR-{id}` | 19,949 |
| `migration_id_map` product rows | 0 (none loaded) |
| Unmatched (barcode absent in DB, no product id) | 2,834 |

**Ready but blocked on variant:** 2,794 source lines still short with no DB variant (discontinued / never-imported SKU).

**Inserted this run:** 545 (clear variant + sale still short + idempotent map miss).

## Amount checks

| Check (`|delta| > ৳1`) | Sales |
| --- | ---: |
| Source header vs Σ source line totals | 22,431 |
| Target header vs Σ target line totals | 11,010 |
| Σ source lines vs Σ target lines | 13,781 |

Bulk historical import averaged `sale_amount / number_of_items` on some lines, so header/line mismatches are expected and were not “fixed” with invented prices.

## Product / variant keys in Mahi

- `products.base_sku` / `product_variants.sku`: `AMAR-{amar_product_id}` (2,315 Amar SKUs + 1,263 non-Amar catalog rows).
- `product_variants.barcode`: numeric Amar barcode (3,576 / 3,578 variants).
- `migration_id_map`: sales + `sale_item_line` idempotency; product entity maps unused in this org.
- `sale_items.line_origin`: backfill uses `other` (allowed constraint).

## Remaining gap (post-execute dry-run)

| Metric | Value |
| --- | ---: |
| Target lines | 40,014 |
| Source lines | 39,704 |
| Net line surplus | +310 |
| Sales still short vs source | 2,088 |
| Unmatched short lines (no variant) | 2,793 |
| Idempotent `sale_item_line` maps | 545 |

Net surplus comes from 1,346 sales with more target lines than source (legacy per-sale averaging). Outstanding shorts are almost entirely missing catalog rows (barcode not in `product_variants`). See `sale-item-reconciliation.csv` per-sale `status` / `match_notes`.

Do not delete sales or truncate lines. Re-run `--dry-run` after catalog fixes or new variant imports.