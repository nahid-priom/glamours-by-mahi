# Search Architecture

- Exact barcode: POS `pos_lookup_variant_by_barcode` (immediate, no debounce).
- Catalogue name/SKU: server `ilike` via `listPosCatalogue({ search })` with 300ms debounce (`useDebouncedValue`).
- Customers: directory RPCs + `pg_trgm` on `name`.
- Invoices: `pg_trgm` on `sales.invoice_no`.
- AbortSignal passed on POS catalogue fetches.
