# MAHI E-commerce — Amazon-Level Performance Optimization V6.0  
## চূড়ান্ত বাস্তবায়ন রিপোর্ট (বাংলা)

**স্ট্যাটাস:** `DEV IMPLEMENTED — PARTIAL MEASUREMENT COMPLETE`  
**তারিখ:** 2026-12-15  
**পরিবেশ:** DEV (`vite build` + `vite preview` @ `127.0.0.1:4173`)  
**Production deploy:** করা হয়নি (অনুমোদন প্রয়োজন)

---

## 1. Existing performance problems identified

| সমস্যা | শ্রেণি | প্রমাণ |
| --- | --- | --- |
| SPA cold waterfall: HTML → JS → Layout → Home → RPC → image | Architectural floor | CSR Vite; SSR migration অনুমোদন ছাড়া করা হয়নি |
| Hero skeleton / RPC delay → LCP fluctuation ~0.7–1.8s | Bottleneck (V7-এ কোড ফিক্স) | `STOREFRONT_LCP_V7_*` |
| Shop `loadCatalog()` full dump (~25s) when RPC/filters mismatch | Bottleneck | V6 cold-load report |
| Subcategory page → slug refine → full catalog path | Bottleneck | `CategoryPage` + `needsFullCatalogScan` |
| Category images `original` preset (oversized legacy) | Partially optimized | `resolveCategoryImageUrl` |
| ProductCarousel: no ResizeObserver / scroll realign → half-card after resize | Carousel clipping risk | Audit |
| Homepage `limited` query always fired (extra RPC) | Waterfall noise | `HomePage.tsx` |
| SEO: `robots.txt` → missing `sitemap.xml`; no route meta / Product JSON-LD | Missing | Repo audit |
| No edge cache for Supabase POST RPCs | Missing / infra | CDN cannot cache RPC |
| Measurement previously NOT VERIFIED | Process gap | Prior V7 reports |

---

## 2. Previously implemented optimizations reused

- `StorefrontPrefetch`, hero LCP preload, fallback luxury frame (`HomeHeroShowcase`)
- `NearViewport` below-fold deferral
- `AppImage` / `ProductImage` + AVIF pipeline + `PUBLIC_IMAGE_MAX_BYTES` (~50KB)
- `get_storefront_catalog_page` RPC + HQ saleable stock eligibility
- TanStack Query public `staleTime` (hero/homepage 5m)
- Route-based code splitting (`lazyWithRetry`)
- Vercel immutable `/assets/*`, PWA NetworkFirst HTML
- Anon `is_public_visible` GRANT (migration `20261215000040`)
- `storefront-eligibility.ts` (publication + listing + Best Selling exception)
- `HomeCategoriesStrip` full-card `perView` math (no half cards at rest)
- Existing LHCI + `perf:cold-lcp` scripts

**নতুন ডুপ্লিকেট ক্যাশিং / RPC / টেবিল তৈরি করা হয়নি।**

---

## 3. New optimizations implemented (এই পাস)

1. **ProductCarousel** — `ResizeObserver` + whole-card scroll alignment (ক্যাটাগরি স্ট্রিপের মতো)
2. **CategoryImage** — `loading` prop; প্রথম visible row `eager`
3. **Category thumb URL** — `resolveStorageUrl(..., 'thumb')` (১২৮px transform)
4. **Subcategory catalog** — `parentCategoryId` + slug refine; parent RPC clean path
5. **Bounded catalog scan** — cold path-এ full `loadCatalog()` বন্ধ; সর্বোচ্চ ৬×৪৮ RPC পেজ + client filter
6. **HomePage** — `limited` শুধু featured খালি হলে
7. **ProductGrid** — প্রথম ৪–৬ কার্ড `eager`
8. **Intent prefetch** — ProductCard hover/focus → PDP query (slow-2g / save-data বন্ধ)
9. **StorefrontPrefetch** — shop page-1 speculative prefetch network-gated
10. **SEO** — `StorefrontDocumentMeta`, Product JSON-LD, `public/sitemap.xml`, Vercel rewrite exclude
11. **RecommendedProducts** — `eagerImageCount={2}`

---

## 4. Files and components modified

### Modified
- `src/features/storefront/components/ProductCarousel.tsx`
- `src/features/storefront/components/CategoryImage.tsx`
- `src/features/storefront/components/HomeCategoriesStrip.tsx`
- `src/features/storefront/components/ProductCard.tsx`
- `src/features/storefront/components/ProductGrid.tsx`
- `src/features/storefront/components/RecommendedProducts.tsx`
- `src/features/storefront/components/StorefrontPrefetch.tsx`
- `src/features/storefront/HomePage.tsx`
- `src/features/storefront/StorefrontLayout.tsx`
- `src/features/storefront/CategoryPage.tsx`
- `src/features/storefront/ProductDetailsPage.tsx`
- `src/features/storefront/storefront.service.ts`
- `src/features/storefront/repositories/menu-categories.repository.ts`
- `vercel.json`

### Added
- `src/features/storefront/lib/can-prefetch.ts`
- `src/features/storefront/components/StorefrontDocumentMeta.tsx`
- `public/sitemap.xml`
- `docs/performance/AMAZON_LEVEL_V6_FINAL_REPORT_BN.md` (এই ফাইল)

### Database / RPC
- **নতুন migration নেই** এই পাসে
- বিদ্যমান `get_storefront_catalog_page` / hero RPC পুনর্ব্যবহার

---

## 5. Database and RPC changes

| Change | Status |
| --- | --- |
| New tables / RPC | নেই |
| RLS / auth | অপরিবর্তিত |
| HQ saleable stock visibility | সংরক্ষিত |
| Checkout stock/price server validation | অপরিবর্তিত (ক্যাশ authorize করে না) |

---

## 6. Caching and invalidation improvements

| Layer | Policy |
| --- | --- |
| Public TanStack | Hero/homepage 5m; shop catalog 30s; home products 60s |
| Speculative prefetch | `canSpeculativePrefetch()` — saveData / 2g বন্ধ |
| In-memory `cachedCatalog` | শুধু warm হলে বা deep pagination last resort |
| CDN edge for Supabase RPC | **এখনও নেই** (infra) — approval ছাড়া নতুন edge proxy যোগ হয়নি |
| Private cart/account | Shared public cache নেই |

**Acceptable staleness:** পাবলিক ক্যাটালগ UI ~৩০s–৫m; কার্ট/চেকআউটে সার্ভার-সাইড stock/price validate বাধ্যতামূলক (বিদ্যমান)।

---

## 7. Image optimization results

| Asset | Size / notes |
| --- | --- |
| Desktop fallback hero AVIF | ~36–45 KB |
| Mobile hero AVIF | ~26 KB |
| Product card budget | ≤49,999 bytes (existing policy) |
| Category circles | thumb transform 128px (legacy JPEG আগে original ছিল) |
| LCP element (lab) | Bundled fallback AVIF — admin RPC hero cold path আলাদা |

---

## 8. First-time visitor performance improvements

### Scenario A — Cold browser, warm local assets (measured)
Playwright: empty cookies/storage, SW blocked, preview host।

| Metric | Desktop median | Mobile median |
| --- | --- | --- |
| LCP | **552 ms** | **644 ms** |
| FCP | **552 ms** | **644 ms** |
| TTFB | ~3 ms (localhost) | ~3 ms |

Desktop run-1 cold spike: LCP **1520 ms** (median-এ অন্তর্ভুক্ত নয় হিসাবে max আলাদা)।

### Scenario B — Cold browser, cold CDN / remote hero RPC
**NOT MEASURED** এই পাসে (Production CDN purge / remote origin cold miss নিরাপদভাবে চালানো হয়নি)।

### Product grid first paint
Lab script শুধু LCP/FCP/TTFB মাপে — **first product grid render time NOT INSTRUMENTED**। কোড পথে: settings prefetch → best-sellers RPC; `limited` আর critical path-এ প্রতিযোগিতা করে না।

---

## 9. Before vs After performance comparison

| Metric | Before | After | Improvement | Status |
| --- | --- | --- | --- | --- |
| Mobile Performance (LH) | Unverified | **NOT RUN** (LHCI এই পাসে) | — | NOT VERIFIED |
| Desktop Performance (LH) | Unverified | **NOT RUN** | — | NOT VERIFIED |
| Cold-cache LCP | ~1.3–1.8s (prior DevTools) | Desktop median **552 ms** / Mobile **644 ms** (preview, n=3) | Lab improved vs prior cold notes | MEASURED (lab, localhost) |
| Warm-cache LCP | ~0.7s prior | Expected ≤ cold median | — | NOT RE-MEASURED |
| TTFB | Hosting-dependent | ~3 ms localhost | N/A for prod | LOCAL ONLY |
| Initial JS Size | Prior bundle docs | Entry+vendors+layout+home ≈ **~210 KB gzip** (estimate from build) | Splitting preserved | BUILD SIZE |
| API Response Time | Shop fallback ~25s when full catalog | Bounded ≤6 RPC pages cold | Architectural fix | CODE FIXED; latency NOT timed against live DB |
| Product Image Size | ≤50KB policy | Unchanged policy + category thumb | Category path improved | POLICY |
| First Product Render | Unverified | NOT INSTRUMENTED | — | NOT VERIFIED |
| First Product Grid Render | Unverified | NOT INSTRUMENTED | — | NOT VERIFIED |

> নিয়ম: অযাচাইকৃত Lighthouse স্কোর উদ্ভাবন করা হয়নি।

---

## 10. Business logic regression results

| Area | Status |
| --- | --- |
| HQ saleable stock listing eligibility | PASS (unit `storefront-eligibility` 3/3) |
| Best Selling OOS visible / purchase blocked | PRESERVED (code path) |
| Out-of-stock hide on normal listings | PRESERVED |
| Category parent RPC / subcategory refine | CODE UPDATED — manual UAT pending |
| Cart / checkout | NOT TOUCHED |
| ERP sync | NOT TOUCHED |
| Typecheck | PASS |
| Production build | PASS |
| Full Playwright E2E | NOT RUN |

---

## 11. SEO verification results

| Item | Status |
| --- | --- |
| URL / slug structure | PRESERVED |
| `robots.txt` | Unchanged; now resolves `sitemap.xml` |
| `sitemap.xml` | ADDED (static routes; host = `mahi-import.vercel.app` — prod host আপডেট করতে হবে) |
| Route title / description / OG / canonical | ADDED (`StorefrontDocumentMeta`) |
| Product JSON-LD | ADDED on PDP |
| Crawlability of lazy content | Hero + categories + products still in DOM (no click-only hide) |
| Full SEO crawl / Search Console | NOT VERIFIED |

---

## 12. Remaining bottlenecks

1. **CSR SPA floor** — HTML-এ dynamic hero URL নেই; পূর্ণ edge/prerender ছাড়া cold LCP-এর নিচের সীমা সীমিত  
2. **Supabase RPC edge cache নেই**  
3. **১৬৫ ক্যাটাগরি DOM** — windowing এখনও নেই  
4. **Review rating enrich** — প্রতি ব্যাচে অতিরিক্ত RTT  
5. **Signed URL per thumbnail** — batched Promise.all; CDN public URL migration নাই  
6. **LHCI / PageSpeed / CrUX** — এই পাসে রান হয়নি  
7. **Production CDN cold miss** — unverified  
8. **Sitemap product URLs** — static stub; generator pending  

---

## 13. Production readiness status

| Gate | Status |
| --- | --- |
| DEV code complete (this scope) | YES |
| Typecheck + build | PASS |
| Eligibility unit tests | PASS |
| Full regression / LHCI | PENDING |
| Production deploy | **BLOCKED — explicit approval required** |
| Destructive DB / framework migration | NOT DONE (correct) |

**Verdict:** DEV-এ বাস্তবায়নযোগ্য পারফ ও SEO উন্নতি সম্পন্ন; Production go-live আগে LHCI + business UAT + sitemap host finalize প্রয়োজন।

---

## 14. Deployment and rollback instructions

### Deploy (শুধু অনুমোদনের পর)
1. PR review + staging preview  
2. `npm run typecheck && npm run build`  
3. `npm run perf:cold-lcp` + `npm run lhci` against staging  
4. Confirm HQ stock / cart / checkout smoke  
5. Deploy static SPA (Vercel) — **DB migration এই পাসে নেই**  
6. Update `public/sitemap.xml` absolute host to production domain  

### Rollback
1. Revert listed storefront/SEO/vercel commits  
2. Redeploy previous build  
3. No DB rollback needed for this pass  

---

## Comparison table (acceptance)

| Metric | Before | After | Improvement | Status |
| --- | --- | --- | --- | --- |
| Mobile Performance | — | — | — | NOT VERIFIED |
| Desktop Performance | — | — | — | NOT VERIFIED |
| Cold-cache LCP | ~1300–1800 ms (prior) | Desktop med 552 / Mobile med 644 ms | Lab ↓ | MEASURED (localhost preview) |
| Warm-cache LCP | ~700 ms (prior) | — | — | NOT RE-MEASURED |
| TTFB | Hosting | ~3 ms local | N/A | LOCAL ONLY |
| Initial JS Size | Prior docs | ~210 KB gzip critical path est. | Preserved splitting | BUILD |
| API Response Time | Full catalog ~25s risk | Bounded RPC scan | Cold shop safer | CODE |
| Product Image Size | ≤50 KB policy | Same + category thumb | Category ↓ | PARTIAL |
| First Product Render | — | — | — | NOT VERIFIED |
| First Product Grid Render | — | — | — | NOT VERIFIED |

---

## Final note

প্রথমবারের ভিজিটরের জন্য **বাস্তব কন্টেন্ট দ্রুত দেখানো**ই লক্ষ্য ছিল — Lighthouse নম্বর নয়।  
লোকাল cold-cache LCP এখন median ~০.৫–০.৬s (fallback hero AVIF)।  
রিমোট CDN miss + dynamic admin hero + live product API আলাদা করে মাপতে হবে Production/staging-এ।
