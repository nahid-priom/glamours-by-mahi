# GGBM V3 — Database Audit (read-only baseline)

**Branch:** `refactor/ggbm-erp-v3-ssot-mobile`  
**Captured:** 2026-12-13  
**Project:** `vahqinuminrcjpussimn` (linked prod)  
**Org:** `aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa`

## Row / balance baseline

| Metric | Value |
|--------|------:|
| Products (not deleted) | 4,087 |
| Products active | 3,528 |
| Variants | 4,087 |
| Customers | 39,105 |
| Suppliers | 223 |
| Sales | 22,907 |
| Purchases | 2,394 |
| Customer ledger rows | 156,409 |
| Supplier ledger rows | 4,937 |
| Customer receivable Σ `current_due` | ৳195,777,272.45 |
| Supplier payable Σ `current_due` | ৳4,362,775.75 |
| Supplier positive due only | ৳4,383,775.75 |
| Supplier advance (negative due) | ৳21,000.00 |
| Suppliers with due > 0 | 28 |
| Stock available (all locations) | 30,578 |

## Branches (MTJ = Mirpur Taj Tower)

| Code | Name | Saleable locs | Saleable available | POS-eligible variants |
|------|------|--------------:|-------------------:|----------------------:|
| HQ | Head Office / Central Warehouse | 1 | 17,323 | 793 |
| BNG | Bashundhara City | 1 | 3,824 | 751 |
| JAM | Jamuna Future Park | 1 | 2,497 | 441 |
| GP | Gulshan Pink City | 1 | 4,533 | 694 |
| MTJ | Mirpur Taj Tower | 1 | 2,401 | 418 |

On-hand on all location types equals saleable available for every branch (migrated stock sits on saleable).

## Root-cause matrix

| Problem | Source | Root cause | Fix | Risk |
|---------|--------|------------|-----|------|
| POS “No products” despite stock | `get_pos_catalog_page` + `auth-session` | All-Branches collapses to `default_branch_id`; errors collapsed to empty UI; category chips client-only | Split selected vs operational branch; error/retry; wire `p_category_id` | Medium |
| Dashboard due ≠ list when branch selected | `get_dashboard_overview` | Due KPIs org-wide; directory branch-scoped | Branch-scope dashboard dues when branch selected | Medium |
| Ledger “Closing” ≠ profile due | Ledger tabs | Default preset `30d` | Default All Time; show master `current_due` | Low |
| Supplier list fail | `get_supplier_directory_cards` | Heavy correlated subqueries / silent dues catch | Aggregate RPC + surface errors | High |
| Stock list vs POS | Products RPC vs POS | Raw on-hand fallback vs saleable available | Prefer valuation available | Medium |
| Migration refs in UI | `reference_type` / notes | Raw `amar_*` labels | Friendly labels; keep DB | Low |

## Verification method

- Re-run this SQL after releases; compare Before/After table in implementation report.
- Per-branch: POS eligible count > 0 for HQ/BNG/JAM/GP/MTJ (confirmed pre-fix).
- No historical row mutations in this audit.
