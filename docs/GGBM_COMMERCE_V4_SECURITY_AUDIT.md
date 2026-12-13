# GGBM Commerce V4 — Security Audit

| Check | Status |
|-------|--------|
| Anon catalogue RPC exposes no cost / ledger | Intended — public fields only |
| `get_storefront_media_health` not granted to anon | Yes |
| Service role not in client | Unchanged |
| RLS on products for anon | Active products only (`storefront_products_select`) |
| Checkout trusts server price/stock | `place_online_order` (existing) |
| Column grants strip cost for anon | Existing `00119` hardening |

Remaining: strengthen `place_online_order` to re-check `is_active`/`published_at` (gap noted in audit; not mutated without focused UAT).
