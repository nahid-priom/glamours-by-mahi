# GGBM Ultrafast Storefront V4.0 — Delivery Report

**Branch:** `refactor/ultrafast-storefront-v4`  
**Decisions:** Production image migration (1A). SSR/prerender deferred (2C).  
**Date:** 2026-12-15

## A. Audit (root causes)

- Oversized Supabase + Vite-bundled PNG/JPEG heroes (multi‑MB) dominated Lighthouse image weight.
- No browser AVIF pipeline; product uploads rejected AVIF; website accepted AVIF but uploaded raw.
- Live hero used desktop-only URLs; promo banners used two CSS-hidden `<img>` tags (dual download risk).
- PDP `getProductBySlug` loaded the full published catalog (~4k products).
- Pure CSR SPA — crawlable HTML deferred to a follow-up phase (2C).

## B. Implementation

### Image migration (production)

- Extended Sharp pipeline: `scripts/commerce-v4/lib/avif-optimize.mjs`
- Batch migrator: `scripts/commerce-v4/migrate-storefront-images.mjs` (resumable checkpoint)
- Local Assets: `scripts/commerce-v4/optimize-local-assets.mjs` + `mahi-assets.ts` now imports `.avif`
- Reports: `reports/image-migration-report.json`, `reports/image-migration-rollback.json`, `reports/local-assets-avif-migration.json`
- Gate: `npm run media:budget-gate`

### Upload protection

- WASM worker: `src/lib/images/image-optimize.worker.ts` (`@jsquash/avif` + resize)
- Policy + hook: `public-image-policy.ts`, `optimize-public-image.ts`, `use-public-image-upload.ts`
- Product choke point: `uploadProductImage` always compresses to ≤50KB AVIF/WebP
- Wired: Product/Variant/Hero/Promo/ShopByStyle/BeautyGuide/HeroSide/Navbar uploaders
- Storage `cacheControl: 31536000` for optimized public media

### Rendering / queries / bundle

- Hero `<picture>` with mobile/tablet sources; promo banners single `<picture>`
- `AppImage` supports `width`/`height`/`srcSet`
- PDP slug: `fetchPublishedProductBySlugHint` (no full catalog)
- Narrowed `needsFullCatalogScan` (price/popular use RPC)
- Fonts: fewer weights, non-blocking load in `index.html`
- Vite: AVIF assets + worker format + `@jsquash` chunk isolation
- `public/robots.txt` (ERP paths disallowed)

## C. Image migration results (measured)

### Local Assets (storefront-critical)

| Metric | Value |
|--------|------:|
| Discovered | 32 |
| Optimized | 32 |
| Exceptions | 0 |
| Original bytes | 10,428,053 |
| Optimized bytes | 436,746 |
| Savings | **95.8%** |

### Production Storage

- Website heroes/promos/categories migrated to content-hashed `.avif` (verified in production DB).
- Product images (production): **945** `opt-*.avif` paths; **595** already-compliant `amar-cover.webp` under 50KB retained as WebP fallback.
- Checkpoint report: **895** unique storage keys processed in aggregate; **70.7%** byte savings; **0** exceptions (`reports/image-migration-report.json`).
- Local Assets: **95.8%** savings (10.4 MB → 0.44 MB).
- Budget gate: **PASS** (`npm run media:budget-gate`).

## D. Performance comparison

Lighthouse before/after scores are **not fabricated** in this report.  
Reproduce after deploy:

```bash
npm run build && npm run preview
npx @lhci/cli autorun --config=lighthouserc.cjs
```

Config: `lighthouserc.cjs` (homepage, shop, search).

Expected primary wins (evidence-based, not claimed as 100/100):

- Multi‑MB hero/banner bytes replaced by ≤50KB AVIF
- No dual desktop/mobile banner downloads
- PDP no longer downloads full catalog JSON

## E. Legacy protection

- No parallel storefront; routes preserved
- ERP/POS/accounting untouched except shared image upload choke point for products
- SEO SSR deferred (2C) — do not claim SEO 100 from this pass alone

## F. QA / rollback

- Typecheck: pass (after worker encode options fix)
- Image budget gate: pass
- Rollback: `reports/image-migration-rollback.json` maps new path → `restorePath`
- Uncommitted WIP from before this branch was stashed as `wip-before-ultrafast-v4`

### Remaining / follow-up

1. SSR/prerender for crawlable product HTML (phase B / decision 2C)
2. Install `@lhci/cli` in CI and pin browser versions
3. Optional: slim `get_storefront_fulfillment_context` price matrix
4. Optional: orphan cleanup of pre-opt Storage objects after retention window
5. Restore stash `wip-before-ultrafast-v4` if homepage WIP still needed
