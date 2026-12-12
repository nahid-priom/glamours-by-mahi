# GGBM V3 — Migration Exceptions

Read-only classification. **No historical amount rewrites** without explicit approval.

| Exception | Evidence | UI handling | Data action |
|-----------|----------|-------------|-------------|
| `amar_customer_ledger` / `AMAR-MASTER` in notes/types | Seed / ledger rows | Friendly labels via `partyLedgerEntryLabel` / `sanitizePartyLedgerNote` | Keep DB metadata |
| Punctuation-only party names | Directory cards | `displayPartyName` → Unnamed Customer/Supplier | Preserve DB value |
| 45 suppliers `PENDING_LEDGER_SUMMARY_ONLY` | Prior Amar align docs | Existing `MissingAmarDataBanner` | No fabricate ledger lines |
| Supplier due list silent empty | Legacy `listSupplierDues` catch | Now throws | N/A |

Unresolved items requiring source evidence before repair remain listed in `docs/migration/`.
