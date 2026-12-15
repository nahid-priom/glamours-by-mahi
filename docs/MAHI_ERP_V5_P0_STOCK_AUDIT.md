# Mahi ERP V5 — P0 Stock Oversell Audit

**Status:** Audit + staging plan only. **No production constraint applied.**  
**Branch:** `feat/mahi-erp-v5-dashboard`  
**Date:** 2026-12-15

## Goal

Never oversell **available** stock (`quantity − qty_reserved` on saleable locations) without silently zeroing historical negatives.

## Current path findings

| Path | Behavior | Gap |
|------|----------|-----|
| `complete_pos_sale` / `_complete_pos_sale_core` | **Updated** (`20261215000021_pos_available_stock_guard.sql`): checks `quantity - qty_reserved >= qty` before sale + before adjust | Historical negatives unchanged; no CHECK constraint |
| Online `place_online_order` / reserve helpers (`20260315000034_…`) | Reserves against **available** (`qty − reserved`) | Correct Mode B semantics for ecommerce |
| Transfers / adjustments | Separate RPCs; can create negatives via receive/adjust if misused | Need staging cases before CHECK |
| Dashboard V5 `negativeStockCount` | Counts variants with available &lt; 0 as-of | Live signal for gate |

## Live snapshot (linked DB at audit time)

- `inventory_balances.quantity < 0`: **0** rows (soft on-hand negatives)
- Available negatives may still exist where `quantity − qty_reserved < 0` even if quantity ≥ 0 — dashboard KPI surfaces these after V5 RPC apply

## Proposed constraint (staging only — do not ship until reviewed)

1. Document every current available-negative row (variant, branch, location, qty, reserved, available, last movement).
2. Staging migration draft (not applied here):

```sql
-- DRAFT ONLY — requires approval + zeroing/write-off plan
-- ALTER TABLE inventory_balances
--   ADD CONSTRAINT inventory_balances_available_nonnegative_chk
--   CHECK (quantity - coalesce(qty_reserved, 0) >= 0);
```

3. Before CHECK: align POS core to reject when `quantity - coalesce(qty_reserved,0) < need` (same as online reserve).
4. Regression matrix: concurrent POS + online reserve, transfer receive, adjustment down, return restock, flash quota (blocked until this gate is green).

## Explicit non-actions (this PR)

- No silent `UPDATE … SET quantity = 0`
- No production CHECK / UNIQUE / trigger for oversell
- Flash sale quota/reservation waits on this gate (plan §7/§11)

## Rollback

N/A for audit-only. If a future constraint migration is applied: drop the CHECK and restore prior RPC body from the migration’s rollback comment.
