# Purchase item recovery

**Status:** `PARTIALLY_VERIFIED` (HQ complete; some branch details 404)

## Source discovery

Authoritative endpoint: `GET /purchase/{id}/details` (JSON) discovered from SPA route map `purchaseDetails`.

## Results

| Metric | Count |
| --- | ---: |
| Source purchase headers | 2,394 |
| Details exported (HQ 942) | 2,240 |
| Purchase items imported | 8,735 |
| Unmatched barcodes | 0 |
| Missing purchase parents | 0 |
| Branch detail HTTP 404 (969+1150) | 154 |
| GP/MTJ source headers | 0 |

Mode B: lines imported only — **no stock posting** from purchase items (opening stock already verified separately).

## Remaining

154 non-HQ purchases return HTTP 404 on details (deleted or inaccessible). Headers remain mapped. Client Excel export of those invoices can close the gap.

Evidence: `migration/amar-solution/reports/purchase-items-export.json`, `purchase-items-import.json`
