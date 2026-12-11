# 151 Supplier XLSX Ledgers — Accounts Match

**Generated:** 2026-12-11  
**Package:** `MAHI_ERP_151_LEDGERS_45_SUMMARIES_HOLD(1)`  
**Script:** `scripts/seed_amar_supplier_xlsx_ledgers.mjs`  
**Org:** `aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa`

## Result

| Metric | Value |
| --- | --- |
| Baseline suppliers (active) | **151** |
| Extra AMAR suppliers soft-hidden (`inactive`) | 26 |
| Ledger lines live (`AMAR-XLSX:`) | 4,589 |
| Accounts `PASS` (purchase + payment + due) | **151 / 151** |
| Purchase match | 151 / 151 |
| Payment match | 151 / 151 |
| Due match (ledger balance = source `balance_due`) | 151 / 151 |
| Suppliers with purchase-item stock lines | 147 |
| Suppliers with zero purchase stock (source purchase = 0) | 4 |

## Mapping rule (critical)

Amar `amount` is **signed due impact**:

- **Positive** → increases payable → `debit`
- **Negative** → decreases payable → `credit` (normal `Purchase Payment`)

Earlier import treated negative payments as reverse debits; that doubled payable and zeroed credits. Fixed and re-imported.

## Stock vs supplier ledger

Purchase stock is matched via Mahi `purchase_items` for `AMAR-P-*` purchases linked to each of the 151 suppliers (qty/lines in reconciliation CSV). The four zero-stock suppliers have **source total purchase = 0** (opening-only ledgers).

## Evidence paths

- `migration/amar-solution/private-reports/supplier-151-ledger-reconciliation.csv`
- `migration/amar-solution/private-reports/supplier-151-ledger-import-summary.json`
- `migration/amar-solution/reports/supplier-xlsx-ledger-import.json`

## Still on HOLD

`03_pending_summaries/` — 45 branch/summary-only suppliers (no full XLSX ledger in package). Not imported as full ledgers.
