# Purchase / payment discovery

## Availability (re-probed)

| Entity | Endpoint | Status | Notes |
| --- | --- | --- | --- |
| Purchases | `/purchase` | **AVAILABLE** | total≈2,240 at HQ; 2,394 across branches exported |
| Purchase returns | `/purchase-return` | AVAILABLE | 1 row |
| Purchase detail lines | `/purchase/{id}` etc. | **NOT_ACCESSIBLE** | HTML/404 — headers only |
| Customer collections | `/contact/customer-due-receive` | AVAILABLE | total=1 |
| Supplier payments | `/contact/supplier-due-pay` | AVAILABLE | total=1 |
| Stock report | `/report/stock` | NOT_ACCESSIBLE | 404 |
| Cashbook / journal | `/account/*` | NOT_ACCESSIBLE | 404 |

## Import outcome

- Purchases imported: **2,394** (`AMAR-P-*`) — 55 headers recovered after purchase-derived suppliers (see `PURCHASE_HEADER_RECOVERY.md`)
- Skipped missing supplier masters: **0**
- Purchase returns: exported, not posted (no item detail)
- Financial transactions: **0** (Mode B keeps party `current_due`; no FT invent)

## Mode B finance

Customer/supplier `current_due` from master import retained as opening AR/AP until full payment ledgers are available.
