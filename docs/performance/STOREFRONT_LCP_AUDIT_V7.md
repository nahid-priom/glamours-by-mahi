# Storefront LCP Audit Manifest — V7.0

**Date:** 2026-12-15  
**Scope:** Glamorous Gallery By Mahi public storefront (DEV)  
**Rule:** Audit → evidence → reuse existing systems → no duplicate pipelines

## Confirmed architecture

- Vite 8 + React 19 SPA (client-rendered)
- TanStack Query + Supabase RPC (`get_active_hero_slides`)
- Existing image stack: `AppImage` / `ProductImage` / commerce-v4 AVIF scripts
- Existing LHCI: `lighthouserc.cjs` + `npm run lhci`
- PWA via `vite-plugin-pwa` (navigate NetworkFirst; assets not precached)

## LCP fluctuation root causes (evidence-based)

| Cause | Mechanism | Impact on 0.7s → 1.3–1.8s |
| --- | --- | --- |
| Hero skeleton gate | `MainHeroCarousel` returned pulse placeholder while `isLoading`, so no `<img>` existed until RPC finished | **Resource Load Delay** — primary |
| SPA waterfall | HTML → JS chunks → layout → HomePage lazy → hero RPC → image URL → download | Cold first visit always pays JS + RPC |
| Aggressive public refetch | `staleTime: 30s` + `refetchOnMount/WindowFocus` on hero | Extra RPC during lab refreshes / tab focus |
| Competing carousel images | All slides mounted with images | Bandwidth contention vs LCP image |
| AppImage opacity fade | `opacity-0` until `loaded` + 300ms transition | Element Render Delay on eager surfaces |
| Warm vs cold cache | Browser/CDN/Query warm visits look ~0.7s; cold miss looks 1.3–1.8s | Explains fluctuation without “random” LCP |

## Priority fixes (implemented in DEV)

1. Remove hero skeleton LCP block — paint fallback / live slide immediately
2. Prefetch hero RPC + Supabase preconnect from `StorefrontPrefetch` (before HomePage settles)
3. Dynamic `rel=preload` for actual LCP image URL
4. Longer public hero/homepage `staleTime` (admin mutations still invalidate)
5. Mount only near-active carousel slides
6. Skip opacity fade for `eager` / `fetchPriority=high` in `AppImage`

## Non-goals / approval gates

- No SSR / framework migration without approval
- No Production deploy / CDN purge without approval
- No destructive DB ops
- Do not hardcode Admin-controlled banners into HTML solely for Lighthouse

## Verification plan

- Production build + `vite preview` (never Vite `dev` as final score)
- Cold browser context (empty cache/storage/SW)
- Mobile + desktop Lighthouse; record min/median/max across ≥5 runs when tooling available
