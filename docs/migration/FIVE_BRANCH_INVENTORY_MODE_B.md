# Five-branch Inventory Mode B

**Status:** `OPERATIONAL_READY` (opening stock verified)  
**Cutoff evidence:** Amar `/products-all?bussiness_id=…` stock snapshots in `products-stock-*.jsonl.gz`  
**Posting mechanism:** `public._adjust_inventory` with idempotency key `AMAR-OPEN:{businessId}:{sourceProductId}`  
**Policy:** Historical Amar sales/returns/purchases are **not** replayed into stock.

## Branch reconciliation (live)

| Branch | Source verified qty | Amar opening posted | Target current qty | Difference | Status |
| --- | ---: | ---: | ---: | ---: | --- |
| HQ | 17,324 | 17,324 | 17,324 | 0 | PASS |
| BNG | 3,852 | 3,852 | 3,852 | 0 | PASS |
| JAM | 2,505 | 2,505 | 2,505 | 0 | PASS |
| GP | 4,534 | 4,534 | 4,534 | 0 | PASS |
| MTJ | 2,420 | 2,420 | 2,420 | 0 | PASS |

Evidence: `migration/amar-solution/private-reports/branch-stock-reconciliation.json`

## Notes

- Branch-only catalog products (275) were created via `seed_amar_missing_branch_products.mjs` before final BNG/JAM/GP openings.
- Zero-qty source rows are intentionally skipped (not treated as verified zero overwrite).
- Stock valuation uses existing `average_unit_cost` / purchase_price where present; historical purchase costs remain incomplete until purchase items are fully imported.
