# Mahi AI Studio V1 — Existing System Audit

**Branch:** `feat/mahi-ai-studio-v1`  
**Date:** 2026-12-15

## Anchors (reuse)

| Concern | Path / note |
|---------|-------------|
| ERP shell | `src/layouts/DashboardLayout.tsx` under `AdminAuthGuard` |
| Permissions | `src/lib/permissions/catalog.ts` + DB `permissions` / `user_has_permission` |
| Product create/edit | `ProductCreateWizard` + `ProductImageUploader` |
| Variant images | `VariantImageUploader` (legacy form; wizard cover-first) |
| Publish path | `uploadProductImage` → bucket `product-images` (private; anon SELECT policy exists) |
| Draft products | `products.status = 'draft'` |
| Edge pattern | JWT + `user_has_permission` RPC (`admin-create-user`) |
| Storefront images | `storefront-catalog.repository` + `ProductImage` / `ProductGallery` |

## Gaps

- No `ai_*` tables, routes, or Edge functions.
- Unapproved AI assets must use a **new private bucket** (`ai-generated-images`) — never unapproved writes to `product-images` (anon SELECT).
- Gemini credentials: Edge secrets only; never `VITE_*`.

## Integration strategy

One engine: product wizard + FloatingAILauncher + `/ai/*` → Edge `ai-generate-product-image` → private storage → human approve → `uploadProductImage`.
