# Baseline reconciliation

## Source vs target (pre Phase B re-export)

| Entity | Source export | Target live | Delta |
| --- | ---: | ---: | ---: |
| Products (+ inactive) | 3,303 | 3,303 | 0 |
| Customers | 34,145 | 34,145 | 0 |
| Suppliers | 151 | 149 | -2 (investigate) |
| Sales | 15,684 | 15,684 | 0 |
| Sale returns | 7,286 | 0 | **-7,286** |
| Purchases | not exported | 0 | discovery required |
| Financial transactions | not exported | 0 | Mode B / discovery |

## Critical gap

Sale returns exported but not imported. Sales import appears complete versus prior `validation.json` (stale at 1,800).

## Inventory / accounting mode

**Mode B:** do not post historical Amar sales/returns as new stock/ledger movements. Use opening stock/balances after history load for reporting.
