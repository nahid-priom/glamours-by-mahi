# Operational readiness matrix — Amar migration

**Org:** `aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa`  
**As of:** 2026-12-11  

| Area | Readiness | Evidence | Go-live note |
| --- | --- | --- | --- |
| **Inventory Mode B opening (5 branches)** | **OPERATIONAL_READY** | `branch-stock-reconciliation.json` — **0 diff** HQ/BNG/JAM/GP/MTJ | Stock balance & valuation reports usable for opening qty |
| Sales headers | **OPERATIONAL_READY** | 22,907 `AMAR-S-*`; branch counts PASS | Sales register / branch reports |
| Sale return headers | **OPERATIONAL_READY** | 7,286 linked | Returns register |
| Sale return **line** SKUs | **IN_PROGRESS** | HTML detail export ~1,350 / 7,286 checkpoint | Reports show lines; SKU fidelity improving |
| Sale **line** items (COGS/margin) | **PARTIAL** | `all-sales-reconciliation.csv`; barcode gaps | Product performance — use with caveat |
| Purchase headers | **OPERATIONAL_READY** | **2,394 / 2,394** | Purchase register headers PASS |
| Purchase **line** items | **IN_PROGRESS** | API export ~1,230 / 2,394 checkpoint | Purchase detail/lines filling via API |
| Suppliers | **OPERATIONAL_READY** | 177 suppliers; 0 blocked purchases | Payables report PASS on `current_due` |
| Customers / AR | **OPERATIONAL_READY** | Due sum PASS; 63k+ ledger lines | Receivables / dues hubs |
| Party ledger (dated) | **OPERATIONAL_READY** | `party-ledger-dated-import.json` | Customer/supplier profile history |
| **Financial transactions / cashbook** | **BLOCKED** | FT count **0**; Amar account API 404 | Cash book, bank recon, full P&amp;L history |
| Courier / COD / HR reports | **NATIVE** | Mahi modules | Not Amar-migrated; operational as empty/new |
| Production build | **PASS** | `PRODUCTION_BUILD_RESULTS.md` | Deployable artifact |

## Overall

| Dimension | Status |
| --- | --- |
| **Transactional documents (sales/returns/purchase headers)** | Verified |
| **Stock opening** | Verified |
| **Party balances** | Verified |
| **Cash & bank history** | Not migrated |
| **Line-level purchase/return detail** | Recovery in progress |

**Summary label:** `DATA MIGRATION VERIFIED — FINANCIAL HISTORY INCOMPLETE` (see `FINAL_MIGRATION_STATUS.md`).