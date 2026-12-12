# Business UAT Results

## Data integrity (read-only, 2026-12-13)

| Entity | Count |
| --- | ---: |
| sales | 22,907 |
| sale_items | 42,807 |
| customers | 39,105 |
| products | 4,087 |
| inventory_balances | 3,101 |
| inventory qty | 30,578 |
| financial_transactions | 0 |

Performance migrations and catalog RPC did **not** mutate business rows.

## Workflow checklist

| Area | Status |
| --- | --- |
| POS catalog browse via RPC | Code wired — manual smoke pending |
| Barcode exact lookup | Existing RPC preserved |
| Checkout `complete_pos_sale` | Unchanged |
| Dashboard fail-closed | Verified in code |
| Report RPC paths | Verified in code |
| Cash/credit sale / returns / purchases mutation UAT | PENDING isolated window |
| Cross-branch unauthorized access | Code: branch access checks on RPCs — negative test PENDING |

Do not leave dummy POS sales in live data.
