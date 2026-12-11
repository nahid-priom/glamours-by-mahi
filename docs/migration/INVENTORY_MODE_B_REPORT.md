# Inventory Mode B report

## Policy

Historical Amar sales/returns/purchases are **not** replayed into `stock_ledger` / `inventory_balances`.

## Cutover

- Stock APIs (`/report/stock`, `/product-stock`, …) remain **404**.
- No `verified-opening-stock.json` provided → **no** `create_opening_stock` posts.
- Existing `inventory_balances` locations retain native/pre-migration quantities.
- Scopes marked `BLOCKED` / `SOURCE_STOCK_UNAVAILABLE` in `private-reports/inventory-reconciliation.csv`.

## To post verified openings later

Provide `migration/amar-solution/verified-opening-stock.json` (or `AMAR_OPENING_STOCK_JSON`) with `{branch_id, variant_id, quantity}` rows, then run:

`node scripts/amar_mode_b_opening_stock.mjs`
