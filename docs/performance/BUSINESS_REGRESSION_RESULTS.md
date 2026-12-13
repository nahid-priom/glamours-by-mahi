# Business Regression Results

## Data integrity (read-only verification)

| Entity | Count after optimization |
|--------|-------------------------:|
| sales | 22,907 |
| sale_items | 42,807 |
| customers | 39,105 |
| products | 4,087 |
| inventory_balances | 3,101 |

No historical business rows were updated, deleted, or reseeded by this performance work.

## Functional expectations (manual / UAT)

- [ ] Cash sale / credit sale still via `complete_pos_sale`
- [ ] Customer collection / supplier payment RPCs unchanged
- [ ] Sale return / purchase flows unchanged
- [ ] Stock transfer / adjustment RPCs unchanged
- [ ] Dashboard KPIs reconcile to sales/P&L reports for same day/branch
- [ ] Report monetary totals match prior definitions (server aggregates)

Transactional RPCs were not rewritten — only read paths and indexes.
