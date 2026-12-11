# UAT checklist — Amar migration

## Data readiness

- [x] Customers 34145
- [x] Suppliers 151
- [x] Sales Regular + recovered parents
- [x] Sale returns 7286 linked
- [x] Product images 1540 in `product-images`
- [ ] Purchases (blocked — Amar 404)
- [ ] Ledger FT/journals from Amar (blocked — Mode B)

## App checks (local vite if Vercel paused)

1. `/hr` not required — focus `/sales`, `/customers/:id`, `/suppliers/:id`, `/products`
2. Open a recovered return-parent invoice and linked return `AMAR-R-*`
3. Customer profile shows sales/returns history for `AMAR-C-*` barcodes
4. Product detail shows Storage cover when `product_images` cover exists
5. Branch filter: BNG/JAM/GP/MTJ/HQ sales counts

## Known caveats

- `customer.current_due` sums from Amar master fields may not equal reconstructed ledger (no collections export)
- Inventory uses existing `inventory_balances`; historical sales did not post stock
