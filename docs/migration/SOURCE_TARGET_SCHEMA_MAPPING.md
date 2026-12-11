# Source → target schema mapping (Amar)

| Source | Target table | Identity | Notes |
| --- | --- | --- | --- |
| products / inactive | `products`, `product_variants` | `base_sku` / variant sku `AMAR-{id}` | Default variant when empty |
| product image URL | `product_images` + storage | cover path | bucket `product-images` |
| customers | `customers` | barcode `AMAR-C-{id}` | `current_due` from source |
| suppliers | `suppliers` | barcode `AMAR-S-{id}` | |
| sales / recovered order | `sales`, `sale_items` | `client_txn_key` `AMAR-S-{id}` | Mode B no stock |
| sale returns | `sale_returns`, `sale_return_items` | `AMAR-R-{id}` | link via nested `sale.id` |
| purchases list | `purchases` | `AMAR-P-{id}` | header only |
| — | `migration_id_map` | entity_type + source_record_id | idempotency / audit |
