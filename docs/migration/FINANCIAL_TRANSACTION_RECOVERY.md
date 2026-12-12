# Financial transaction recovery

**Status:** `BLOCKED` / `HISTORICAL_DOCUMENT_ONLY` for cashbook

| Metric | Live value | Notes |
| --- | ---: | --- |
| `financial_transactions` (not deleted) | 0 | Soft-deleted native demo rows remain historically |
| Amar FT (`AMAR-%`) | 0 | Cashbook / journal / expense endpoints 404 or empty |
| Party AR (`customers.current_due`) | 195,468,206.45 | Mode B opening |
| Party AP (`suppliers.current_due`) | 4,227,046.75 | Mode B opening |

## Attempted recovery

- `/account/cashbook`, `/account/journal`, expense list probes → blocked or non-usable
- `/contact/customer-due-receive`, `/contact/supplier-due-pay` → available but sparse totals
- Customer due report exported (74,175 invoice-level rows) for reconciliation evidence only

## Posting policy

Do not invent cash/bank movements. New ERP transactions continue to post through existing accounting SSOT. Historical Amar documents remain Mode B reporting rows without FT replay.
