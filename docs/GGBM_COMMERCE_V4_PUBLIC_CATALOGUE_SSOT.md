# GGBM Commerce V4 — Public Catalogue SSOT

## Eligibility (all must pass)

1. `products.is_active = true`
2. `published_at IS NOT NULL`
3. `coalesce(status,'active') = 'active'`
4. At least one active variant with saleable **available > 0** on fulfillment branch
5. Effective selling price > 0 (`resolve_effective_price`)

Out-of-stock, inactive, unpublished, and zero-price products are excluded from public listings (`isShopVisible` + RPC).

Direct PDP URLs for previously indexed OOS products may still resolve via legacy catalog path; purchase actions remain disabled when stock is 0.

## RPCs

| RPC | Audience |
|-----|----------|
| `get_storefront_catalog_page` | anon + authenticated |
| `get_storefront_media_health` | authenticated only |
| `get_storefront_fulfillment_context` | anon (existing) |
| `place_online_order` | anon (existing) |
