# GGBM Commerce V4 — Repository Audit

**Branch:** `refactor/ggbm-luxury-commerce-v4`  
**Captured:** 2026-12-13  
**Linked project:** `vahqinuminrcjpussimn`

## Architecture (verified)

| Area | Implementation |
|------|----------------|
| Public routes | `/`, `/shop`, `/product/:slug`, `/search`, `/cart`, `/checkout`, `/category/:slug`, `/account/*` |
| Wishlist | `/account/wishlist` (not `/wishlist`) |
| CMS | `/settings/website/*` — navbar, hero, homepage, footer, **media** |
| Catalogue load (legacy) | PostgREST `products` + nested embeds via `fetchPublishedCatalog` |
| Catalogue SSOT (V4) | RPC `get_storefront_catalog_page` + client `isShopVisible` (price & stock) |
| Inventory | Fulfillment branch (central-first) saleable `on_hand − reserved` — same model as `place_online_order` |
| POS | Separate `get_pos_catalog_page` (branch-scoped) — do not merge |
| Checkout | `place_online_order` — preserved |
| Images | Buckets `product-images`, `website-media`; placeholder fallback |

## Root causes addressed in V4

| Problem | Root cause | Fix |
|---------|------------|-----|
| OOS products in public shop | `isShopVisible` allowed zero stock | Require stock + price |
| Full-catalog client filter | No public page RPC | `get_storefront_catalog_page` |
| Category covers all missing | `image_url` unused; 00016 join matched 0 | 00017 backfill from product images (60 cats) |
| No media audit UI | Missing admin surface | `/settings/website/media` + reports CSVs |

## Baseline counts

| Metric | Value |
|--------|------:|
| Total products | 4,087 |
| Active | 3,528 |
| Variants | 4,087 |
| Categories | 165 |
| Brands | 332 |
| Products with images | 1,540 |
| Publicly sellable (central fulfillment) | ~787 |
| Active OOS (hidden from listings) | ~2,735 |
| Sellable missing images | ~392 |
| Categories with covers after 00017 | 60 |
| Categories still missing covers | 105 |
