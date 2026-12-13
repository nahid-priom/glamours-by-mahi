# GGBM Commerce V4 — Architecture

```
ERP masters (products, variants, categories, brands, prices)
        │
        ▼
Inventory SSOT (saleable locations: on_hand − reserved)
        │
        ├─ POS: get_pos_catalog_page (branch-scoped, authenticated)
        │
        └─ Storefront fulfillment (central-first branch)
                │
                ├─ get_storefront_catalog_page (anon, paginated, in-stock only)
                ├─ get_storefront_fulfillment_context
                └─ place_online_order → reserve → fulfil
```

Authoritative sources remain ERP tables. No parallel catalogue or stock database.
