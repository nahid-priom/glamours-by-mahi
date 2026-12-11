# Return item verification

**Status:** `PARTIALLY_VERIFIED` (actual details recovered and applied for matchable lines)

## Source discovery

Authoritative endpoint: `GET /sale/return/{id}/details` (HTML modal table) from SPA route `details`.

## Export results

| Metric | Count |
| --- | ---: |
| Returns with detail fetched | 7,286 |
| Actual return lines exported | 10,367 |
| Empty detail bodies | 31 |
| Export errors | 0 |

## Replacement results (Mode B, no stock posting)

| Metric | Count |
| --- | ---: |
| Returns replaced | 7,148 |
| Estimated lines soft-deleted | 11,229 |
| Verified lines inserted | 10,051 |
| Unmatched product names | 316 |
| No sale-item match | 107 |
| Empty detail skipped | 31 |
| Errors | 0 |
| Live return items after | 10,250 |
| Verified returns mapped | 7,148 |

Idempotency: second run maps `already_verified` and inserts 0 new business lines.

Evidence: `migration/amar-solution/reports/return-items-export.json`, `return-items-verify-run2.log`, `private-reports/return-item-verification.json`
