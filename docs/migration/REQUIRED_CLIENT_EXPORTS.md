# Required client exports (remaining)

Only items still blocked after authorized API/HTML recovery:

1. **Purchase invoice details (154 invoices)** — BNG/JAM purchases where `/purchase/{id}/details` returns 404. Need Excel/PDF of line qty + unit cost + barcode.
2. **Cashbook / bankbook / expense / journal** — source endpoints unavailable; needed only if full historical FT replay is required (Mode B openings already present for AR/AP).
3. **Optional:** barcodes for ~316 return lines unmatched by product name (actual names already exported).

Stock snapshots, HQ purchase lines, and return details were recovered without further client files.
