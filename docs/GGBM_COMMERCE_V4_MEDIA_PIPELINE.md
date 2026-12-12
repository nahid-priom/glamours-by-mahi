# GGBM Commerce V4 — Media Pipeline

## Rules

- Preserve originals in Storage; never rename JPG→AVIF.
- Optimize with Sharp: `node scripts/commerce-v4/optimize-to-avif.mjs <file>`
- Validate `ftyp` box and MIME `image/avif`.
- Category covers may store Storage paths; storefront resolves via `resolveStorageUrl`.

## Media Center

Admin: `/settings/website/media` → `get_storefront_media_health`.

## Reports

Generated into `reports/` (not a public app route):

- `missing_product_images.csv` (392 P1 sellable)
- `public_product_eligibility.csv`
- `out_of_stock_hidden_products.csv`
- `missing_category_images.csv`
- `category_image_audit.csv`

Broken-URL Storage HEAD probes and full AVIF batch conversion remain operational follow-ups (documented stubs, not fake audits).
