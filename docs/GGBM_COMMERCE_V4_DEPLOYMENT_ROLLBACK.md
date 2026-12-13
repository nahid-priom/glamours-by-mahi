# GGBM Commerce V4 — Deployment & Rollback

## Branch

`refactor/ggbm-luxury-commerce-v4` (includes preserved ERP V3 SSOT worktree changes).

## Migrations applied on linked prod

- `20261213000015_ggbm_commerce_v4_storefront_catalog.sql`
- `20261213000016_ggbm_commerce_v4_category_covers.sql` (0 rows — superseded)
- `20261213000017_ggbm_commerce_v4_category_covers_fix.sql` (60 category covers)

## Rollback

- Drop/replace RPCs with prior absence (shop falls back to PostgREST catalog).
- Category `image_url` values can be nulled if covers must be reverted (paths only; product images untouched).
- Do **not** merge to `main` until UAT evidence exists.
