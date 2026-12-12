# GGBM V3 — Inventory Stock SSOT

**Selling / POS / Products available stock** uses **saleable locations only**:

`available = max(on_hand − qty_reserved, 0)`

Authority surfaces:

| Surface | Source |
|---------|--------|
| POS catalogue | `get_pos_catalog_page` (saleable, available > 0) |
| Inventory overview | `get_inventory_*` with `p_include_non_saleable: false` by default |
| Product list badges | Valuation breakdown preferred; list RPC on-hand as fallback |

Checkout posts through `complete_pos_sale` to the branch saleable location (unchanged).

Baseline (2026-12-13): all five Amar branches (HQ/BNG/JAM/GP/MTJ) have saleable locations and positive POS-eligible variant counts.
