# Final migration report — Amar V3

## Status

**DEV UAT READY** (not production cutover)

## Source vs target

| Entity | Source | Target |
| --- | ---: | ---: |
| Products (+inactive export) | 3303 | 3578 |
| Customers | 34145 | 34145 |
| Suppliers | 151 | 151 |
| Sales (Regular export) | 15684 | — |
| Sales including recovered return parents | — | 22907 |
| Sale returns | 7286 | 7286 |
| Purchases | unavailable (404) | 0 |
| Financial transactions | unavailable | 0 |
| Product images | — | 1540 |

## Five-branch notes

- Regular exported sales already matched BNG/JAM/GP/MTJ/HQ file counts before recovery.
- Recovered return-parent sales mostly attributed to HQ processing branch when selling business missing.
- Returns: 7286/7286 imported; HQ processing branch owns 7276 source rows.

## Idempotency

- Returns second run: 7286 idempotent, 0 inserts
- Recovered sales second run: 7223 idempotent, 0 inserts

## Blockers

- Amar purchase/payment/stock endpoints not available via authorized probes (404)
- Mode B: keep existing `inventory_balances` as cutover baseline; do not replay history into stock
- Frontend host `mahi-import.vercel.app` may be fair-use paused

## Security

- Amar credentials live only in `.env.local` (gitignored). Rotate after cutover.
