# GGBM Commerce V4 — Category Audit

Source export: `reports/category_image_audit.csv` (165 categories).

| Finding | Count |
|---------|------:|
| Categories total | 165 |
| Covers after product-image backfill (00017) | 60 |
| Still missing covers | 105 |
| Suggested action for empty sellable | hide_from_homepage |

Covers use **existing** `product_images.storage_path` values only (Priority 1). Remaining 105 lack in-stock imaged products on the fulfillment branch — see `reports/missing_category_images.csv`.
