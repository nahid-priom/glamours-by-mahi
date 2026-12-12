# GGBM Commerce V4 — SEO & Performance

## SEO

SPA (Vite) — metadata is client-rendered. Do not claim SSR. Preserve existing product slugs; OOS products stay URL-reachable but off listings. SEO admin tab remains a placeholder pending company settings.

## Performance

- Shop prefers `get_storefront_catalog_page` (server pagination) when filters are clean.
- Legacy full-catalog path remains fallback for style/collection/slug filters.
- Target CWV: LCP ≤ 2.5s / INP ≤ 200ms / CLS ≤ 0.1 — **not measured in this pass** (verification pending).
