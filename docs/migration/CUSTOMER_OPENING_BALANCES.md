# Customer opening balances

**Status:** `OPERATIONAL OPENING BALANCES VERIFIED` (Mode B) — historical payment replay incomplete

## Model

Amar customer `current_due` retained on masters as operational receivable opening position.

Supporting Amar ledger lines exist (`customer_ledger` notes `AMAR-%`) for statement presentation without replaying unavailable cashbook history into `financial_transactions`.

## Live totals

| Metric | Value |
| --- | ---: |
| Customers | ~38,824+ |
| Customers with due > 0 | 33,196 |
| Sum `current_due` | 195,468,206.45 |
| Amar customer ledger lines | 63,588 |

## Source comparison

`customer-due-report.jsonl.gz` (invoice-level outstanding rows): 74,175 rows; amount sum ≈ 196,045,547.

Difference vs party `current_due` sum ≈ 577k (definition mismatch: invoice due report vs party closing balance). Not forced to match by inventing collections.

## Blockers

- Detailed customer collection history mostly unavailable (`/contact/customer-due-receive` returned sparse rows).
- Live `financial_transactions` for Amar = 0 (cashbook/journal endpoints blocked).
