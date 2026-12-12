# Return item verification

**Status:** `FINALIZED`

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
| Returns verified (mapped) | **7,255** |
| Verified lines live | **10,208** |
| Unmatched product names | **0** |
| Returns without items | **0** |
| Empty detail skipped | 31 |

### HTML entity fix (2026-12-11)

Amar HTML details encode `&`, `"`, `'` as `&amp;` / `&quot;` / `&#039;`. Matching now decodes entities before name compare. Re-verified **107** returns / **111** lines previously unmatched.

Idempotency: subsequent runs map `already_verified` and insert 0 new business lines for completed returns.

Evidence: `migration/amar-solution/reports/return-items-verify.json`, `private-reports/return-item-verification.json`, `private-reports/return-item-unmatched.csv`  
Master: `docs/migration/ITEMS_FINALIZATION.md`
