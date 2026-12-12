# GGBM V3 — Deployment & Rollback

## Feature branch

`refactor/ggbm-erp-v3-ssot-mobile`

Do **not** merge to `main` until UAT evidence is attached.

## Additive migrations applied on linked prod

- `20261213000013_ggbm_v3_dashboard_due_branch_scope.sql`
- `20261213000014_ggbm_v3_supplier_directory_cards_perf.sql`

## Rollback (RPC)

Restore prior function bodies from:

- `20261213000012_dashboard_slim_and_pos_catalog.sql` → `get_dashboard_overview`
- `20260315000155_supplier_360_profile_directory_stock.sql` → `get_supplier_directory_cards`

No table drops; no data mutations in these migrations.

## App rollback

`git revert` / reset feature branch commits; redeploy previous build.
