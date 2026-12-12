# Purchase header recovery

**Status:** `PASS`

| Metric | Count |
| --- | ---: |
| Source purchase headers | 2,394 |
| Mapped Amar purchases (`AMAR-P-*`) | 2,394 |
| Remaining blocked | 0 |
| Suppliers (incl. recovered historical) | 177 |

Previously blocked headers (~55) were resolved by creating verified historical suppliers from nested purchase `supplier_id` / `supplier` / `supplier_mobile` fields (`scripts/seed_amar_missing_purchase_suppliers.mjs`).

No fake suppliers were invented. Guest / Stock Management identities were preserved as distinct source IDs when present.
