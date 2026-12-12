# Sale item reconciliation

**Status:** `FINALIZED`

## Exact discrepancy categories (pre/post repair)

| Metric | Value |
| --- | ---: |
| Original source sale headers | 15,684 |
| Recovered source sale headers | 7,223 |
| Unique source sales | 22,907 |
| Target Amar sales | 22,907 |
| Target sale_items before repair | 40,014 |
| Lines inserted this run | 2,793 |
| Sales repaired | 2,088 |
| Historical products/variants created | 12 / 12 |
| Unresolved recoverable lines | **0** |
| Target sale_items after repair | **42,807** |
| Sales without items | **0** |

## Matching priority used

1. Existing target line presence (barcode+qty)
2. Variant barcode
3. Product `base_sku = AMAR-{source_product_id}`
4. Create inactive historical product/variant from verified source identity (id/name/barcode)

## Remaining definition note

Source nested `saleProducts`/`cart` can exceed target lines when both structures are counted (duplicates / dual payloads). Remaining “short vs raw source count” cases are overlap already represented in target — not unmapped barcodes (`unresolved_lines=0`).

Evidence: `migration/amar-solution/private-reports/sale-item-reconciliation.json`  
Master: `docs/migration/ITEMS_FINALIZATION.md`
