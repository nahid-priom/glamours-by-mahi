# GGBM V3 — Financial Reconciliation

## Authority

| Metric | Authority |
|--------|-----------|
| Party due / advance | `customers.current_due` / `suppliers.current_due` (numeric) |
| Ledger running balance | `get_customer_ledger_statement` / `get_supplier_ledger_statement` |
| Dashboard period sales/collection | `get_dashboard_overview` date window |
| Dashboard current dues | Same master `current_due`, **branch-filtered when header branch selected** (migration `20261213000013`) |

## Baseline org totals (All Branches)

| Metric | Value |
|--------|------:|
| Customer receivable Σ | ৳195,777,272.45 |
| Supplier payable Σ (net) | ৳4,362,775.75 |
| Supplier positive due | ৳4,383,775.75 |
| Supplier advance | ৳21,000.00 |

Screenshot dashboard values match org-wide `current_due` sums. List “Due only” and directory KPIs must use the same master field under the same branch scope.

## Advances

Negative `current_due` = advance. Dashboard exposes `customerAdvance` / `supplierAdvance` separately when > 0.

## Do not

- Force totals to match screenshots after scope changes.
- Net unrelated parties.
- Double-count migrated ledger + invoice as separate events when they represent one economic event (see migration exceptions).
