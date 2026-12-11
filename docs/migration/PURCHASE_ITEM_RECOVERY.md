# Purchase item recovery

**Status:** `FINALIZED` (with documented source gap)

## Source discovery

Authoritative endpoint: `GET /purchase/{id}/details` (JSON) discovered from SPA route map `purchaseDetails`.

## Results

| Metric | Count |
| --- | ---: |
| Source purchase headers | 2,394 |
| Details exported (available) | 2,240 |
| Purchase items imported | **8,735** |
| Purchases with items | **2,240** |
| Unmatched barcodes | 0 |
| Missing purchase parents | 0 |
| Branch detail HTTP 404 (969+1150) | **154** |
| GP/MTJ source headers | 0 |

Mode B: lines imported only — **no stock posting** from purchase items (opening stock already verified separately).

## Source-404 gap (final)

154 Bashundhara City + Jamuna Future Park purchases remain headers-only. Amar returns permanent HTTP 404 on details; list API exposes only product **count**; edit/print/report/branch-switch probes found no line payload. Headers tagged `ITEMS_SOURCE_404`.

| Gap metric | Value |
| --- | ---: |
| Invoices | 154 |
| Source product-count sum | 609 |
| Grand total (Mahi) | 5,608,270 |

Register: `migration/amar-solution/private-reports/purchase-items-source-404.csv`  
Master: `docs/migration/ITEMS_FINALIZATION.md`
