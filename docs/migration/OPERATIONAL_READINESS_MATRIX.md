# Operational readiness matrix — Amar migration

**Org:** `aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa`  
**As of:** 2026-12-11 (post finalize)

| Area | Readiness | Evidence | Go-live note |
| --- | --- | --- | --- |
| **Inventory Mode B opening (5 branches)** | **OPERATIONAL_READY** | `branch-stock-reconciliation.json` — **0 diff** HQ/BNG/JAM/GP/MTJ | Stock balance usable for opening qty |
| Sales headers | **OPERATIONAL_READY** | 22,907 `AMAR-S-*`; branch counts PASS | Sales register / branch reports |
| Sale **line** items | **READY_WITH_DOCUMENTED_HISTORICAL_LIMITATIONS** | 42,807 Amar sale_items (+2,793 this run) | Nested-count / legacy average caveats remain |
| Sale return headers | **OPERATIONAL_READY** | 7,286 linked | Returns register |
| Sale return **lines** | **READY_WITH_DOCUMENTED_HISTORICAL_LIMITATIONS** | 7,148 returns verified; 10,051 actual lines; 316 unmatched names | Estimated lines superseded where matched |
| Purchase headers | **OPERATIONAL_READY** | **2,394 / 2,394** | Purchase register PASS |
| Purchase **line** items | **READY_WITH_DOCUMENTED_HISTORICAL_LIMITATIONS** | 8,735 HQ items; 154 BNG/JAM detail 404 | Header amounts intact; missing branch lines need client export |
| Suppliers | **OPERATIONAL_READY** | 177 suppliers; 0 blocked purchases | Payables on `current_due` |
| Customers / AR | **OPERATIONAL_READY** | Due sum PASS; 63k+ ledger lines | Receivables hubs |
| Party ledger (dated) | **OPERATIONAL_READY** | `party-ledger-dated-import.json` | Profile history |
| **Financial transactions / cashbook** | **BLOCKED** | FT live **0**; Amar account API 404 | Cash/bank history not migrated |
| Courier / COD / HR reports | **NATIVE** | Mahi modules | Not Amar-migrated |
| Production build | **PASS** | typecheck / lint / build | Full live UAT still pending |

## Overall

| Dimension | Status |
| --- | --- |
| **Transactional documents (sales/returns/purchase headers)** | Verified |
| **Stock opening** | Verified |
| **Party balances** | Verified (Mode B) |
| **Cash & bank history** | Not migrated |
| **Line-level purchase/return/sale detail** | Largely recovered; residual gaps documented |

**Summary label:** `OPERATIONAL READY — HISTORICAL LIMITATIONS DOCUMENTED`
