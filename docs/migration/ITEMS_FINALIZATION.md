# Items finalization — sale / purchase / return

**Generated:** 2026-12-11  
**Status:** `ITEMS_FINALIZED`  
**Org:** `aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa`

## Live totals

| Domain | Headers | Line items | Headers without items |
| --- | ---: | ---: | ---: |
| Sales (`AMAR-%`) | 22,907 | **42,807** | **0** |
| Purchases (`AMAR-P-%`) | 2,394 | **8,735** | **154** (source 404) |
| Sale returns (`AMAR-R-%`) | 7,286 | **10,208** | **0** |

## Fixes applied this pass

1. **Return items** — HTML entities (`&amp;`, `&quot;`, `&#039;`) in Amar detail product names blocked catalog/sale-item match. `normName` now decodes entities. **111** unmatched lines → **0**; **107** returns re-verified; verified returns mapped **7,255**.
2. **Sale items** — already **0** unresolved recoverable / **0** sales without items (prior repair). Source nested cart+`saleProducts` double-count remains a definition gap only.
3. **Purchase items** — HQ **2,240** purchases fully lined. Remaining **154** Bashundhara/Jamuna purchases: Amar `GET /purchase/{id}/details` permanently **HTTP 404**; list payload only has product **count**; edit/print/report/branch-switch probes found **no** line payload. Headers tagged `ITEMS_SOURCE_404`. No invented SKUs (Mode B).

## Evidence

- `migration/amar-solution/private-reports/items-finalization-summary.json`
- `migration/amar-solution/private-reports/purchase-items-source-404.csv`
- `migration/amar-solution/private-reports/return-item-unmatched.csv` (empty body)
- `migration/amar-solution/reports/return-items-verify.json`
- `migration/amar-solution/private-reports/sale-item-reconciliation.json`

## Close path for the 154 (external)

Client Excel/PDF export of those invoices from an Amar session that still holds branch detail history — then import via `scripts/seed_amar_purchase_items.mjs`.
