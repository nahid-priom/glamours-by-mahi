# QA results

## Migration functional checks

| Check | Result |
| --- | --- |
| Sales identity union vs target | PASS (22,907) |
| Returns all linked | PASS (7,286 / 0 unlinked) |
| Orphan sale/return items | PASS (0) |
| Idempotent re-run | PASS (delta 0) |
| Purchases headers | PARTIAL (2,339 / 2,394) |
| Opening stock auto-post | BLOCKED |
| FT history | BLOCKED / Mode B |

## Repo scripts executed this finalization

- `node scripts/amar_migration_validate_target.mjs`
- `node scripts/seed_amar_returns.mjs`
- `node scripts/amar_backfill_sale_id_map.mjs`
- `node scripts/amar_conflict_audit.mjs`
- `node scripts/amar_backfill_sale_items.mjs`
- `node scripts/seed_amar_product_images.mjs`
- `python3 scripts/amar_migration.py --discover`
- money export + `node scripts/seed_amar_purchases.mjs`
- `node scripts/amar_mode_b_opening_stock.mjs`
- idempotency second run (recovered/returns/purchases)

Typecheck/lint/build outcomes recorded below after command execution.

- `npm run typecheck`: **PASS** (exit 0)
- `npm run lint`: **PASS** (exit 0; existing warnings only)
- Full `npm run build` / e2e suite not re-run in this wave (migration-script focus); use `npm run verify` before production cutover.
