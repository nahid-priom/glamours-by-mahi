# Remaining blockers (updated)

1. **Financial transaction history** — cashbook/journal/expense endpoints unavailable; live Amar `financial_transactions` = 0. Party `current_due` + Amar ledger lines used for Mode B opening AR/AP.
2. **154 non-HQ purchase details** — `/purchase/{id}/details` returns HTTP 404 for BNG/JAM historical invoices. Headers mapped; line items unavailable without client export.
3. **~316 return lines unmatched by product name** — actual HTML detail recovered but cannot bind to sale_item/catalog without barcode; retained in unmatched evidence CSV.
4. **~31 returns with empty detail HTML** — header only.
5. **Sale-item nested-count gap** — after inserting 2,793 missing lines (0 unresolved barcodes), some invoices still show nested source row counts > target due to cart/saleProducts overlap definitions; not treated as inventable lines.
6. **Complete business UAT** — production build/typecheck/lint passed; end-to-end POS money UAT not executed against live client DB (requires approved isolated window).
7. **Product images** — coverage incomplete for nopic / missing source URLs (not invented).

## Cleared since prior report

- Opening inventory Mode B for HQ/BNG/JAM/GP/MTJ (0 qty difference).
- Purchase headers 2,394/2,394.
- HQ purchase line items 8,735 imported.
- Actual return detail export for all 7,286 returns.
