# Return item verification

**Status:** `IN_PROGRESS` → actual details recovered; replacement posting in progress

## Source discovery

Authoritative endpoint: `GET /sale/return/{id}/details` (HTML modal table) from SPA route `details`.

## Export results

| Metric | Count |
| --- | ---: |
| Returns with detail fetched | 7,286 |
| Actual return lines exported | 10,367 |
| Empty detail bodies | 31 |
| Export errors | 0 |

## Verification / replacement (Mode B)

Script: `scripts/amar_verify_return_items.mjs`

- Soft-deletes proportional estimated lines
- Inserts actual lines matched by product name → original sale_item / catalog
- Uses `condition='sellable'` (schema constraint); verification identity in `migration_id_map` (`sale_return_item_verified`)
- **No stock posting**

Dry-run projection: ~7,148 returns replaceable; ~10,051 lines; ~316 unmatched names; ~107 without sale-item match.

Live progress is recorded in `migration/amar-solution/reports/return-items-verify-run2.log` and `private-reports/return-item-verification.json` on completion.

## Policy

Estimated quantities must not drive verified stock/COGS reports. Verified header return amounts remain authoritative for amount-level reports.
