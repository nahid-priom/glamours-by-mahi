# Sale item reconciliation

**Status:** `PARTIALLY_VERIFIED` → strong recovery pass for recoverable lines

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
| Unresolved recoverable lines | 0 |
| Target sale_items after repair | 42,807 |

## Matching priority used

1. Existing target line presence (barcode+qty)
2. Variant barcode
3. Product `base_sku = AMAR-{source_product_id}`
4. Create inactive historical product/variant from verified source identity (id/name/barcode)

## Remaining gap

Source nested `saleProducts`/`cart` still exceeds target lines for many invoices when counting every nested row (including duplicates / dual cart+saleProducts structures). Remaining short invoices are primarily **definition/overlap** cases already represented in target, not unmapped barcodes (unresolved=0 after identity recovery).

Evidence: `migration/amar-solution/private-reports/sale-item-reconciliation.json`
