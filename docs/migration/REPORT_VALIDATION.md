# Report validation

## Integrity smoke (DB)

- Amar sales `status=completed`: 22,907
- Amar returns `approved/completed`: 7,286
- Orphan sale_items: 0
- Orphan return items: 0
- Returns with missing sale FK: 0

## Existing report surfaces

| Report area | Expected migration behavior | Status |
| --- | --- | --- |
| Sales register (`reports.repository`) | completed sales by `completed_at` | PASS (rows present) |
| Returns register | approved/completed returns | PASS |
| P&amp;L RPC | sales − returns | PASS_WITH_VERIFIED_SCOPE_DIFFERENCE (Mode B; no FT) |
| Dashboard overview | uses same completed/return statuses | PASS |
| Customer ledger | depends on ledger/FT postings | PARTIAL_SOURCE_DATA |
| Inventory valuation | needs verified cost/stock cutover | BLOCKED |
| Purchase reports | headers imported | PARTIAL_SOURCE_DATA (no lines) |

Full numeric Amar↔Mahi report matching for cash/stock requires source stock + payment ledgers still blocked.
