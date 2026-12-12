# Returns recovery report

| Metric | Value |
| --- | ---: |
| Source returns | 7,286 |
| Previously blocked `unlinked_sale` | 7,267 |
| Final target `AMAR-R-*` | 7,286 |
| Unlinked after recovery | 0 |
| Return items | 11,428 |

## Root cause of original failures

Returns were imported before recovered parent sales existed. Linker uses `AMAR-S-{sale.id}`. After recovered sales import completed, re-run linked all parents.

## Implementation notes

- Mode B: inserts `sale_returns` / `sale_return_items` only — does **not** call `approve_sales_return`.
- `return_no` forced to `AMAR-R-{id}` because source invoice numbers collide with sale invoices.
- Return lines synthesized by allocating header total across parent sale items (list payload lacks return SKUs) → `PARTIAL_DETAIL_AVAILABLE`.
- HQ processing branch holds 7,276 returns; selling_business mismatch count = 0 in importer stats.
