# MAHI Cold-Load Catalog Optimization V4.0 — ইমপ্লিমেন্টেশন রিপোর্ট

**স্ট্যাটাস:** `DEV IMPLEMENTED — MEASUREMENT PARTIAL`  
**তারিখ:** 2026-12-15  
**পরিবেশ:** DEV only (Production deploy করা হয়নি)

---

## A. Root Cause Summary

1. **হোমপেজ প্রোডাক্ট সেকশন ফাঁকা থাকত** — `enabled: settingsReady` থাকাকালীন TanStack Query v5-এ `isLoading === false`, কিন্তু `isPending === true`। UI শুধু `isLoading` দেখত, তাই স্কেলিটন আসত না; `ProductCarousel` খালি অ্যারেতে `null` রিটার্ন করত → শুধু হেডার, নিচে ফাঁকা।
2. **ক্যাটাগরি ড্রপডাউন দ্রুত** — `useMenuCategories` লেআউট মাউন্টে চলে, লম্বা `staleTime`, কোনো settings গেট নেই। হোম প্রোডাক্ট কোয়েরি লেজি `HomePage`-এর পরে এবং settings-এর পরে শুরু হত; প্রিফেচও ছিল না।
3. **মিথ্যা “Showing 0 products”** — `total ?? 0` + `formatShowingRange` লোডিং ফ্ল্যাগ ছাড়াই রেন্ডার; গ্রিডে স্কেলিটন থাকলেও হিরো/টুলবারে ০ দেখাত।
4. **অতিরিক্ত `fetchPublic()`** — HomePage ID পাঠালেও সার্ভিস খালি ID-তে আবার settings ফেচ করত।
5. **কারেটেড ID সব OOS/unpublished** হলে খালি অ্যারে ফিরত, অটো-ক্যাটালগে পড়ত না।

---

## B. Implementation Summary

| কাজ | বিবরণ |
| --- | --- |
| Loading lifecycle | `isPending` + settings gate; হোম/কাস্টম/সার্চ/PDP |
| Prefetch | `StorefrontPrefetch`: circles + best/new/trending/featured |
| False empty | `formatShowingRange({ loading })`, `isCatalogPending` |
| Dedupe | Explicit `selectedIds` থাকলে settings re-fetch স্কিপ |
| Fallback | Curated খালি হলে `listFastShopProducts` |
| Empty UI | নিশ্চিত ০ প্রোডাক্টে সেকশন হাইড (হেডার-অনলি গ্যাপ নয়) |
| Related/Recommended | Skeleton + আগে prefetch margin |

**Shared CDN cache:** Supabase RPC POST — এডজ shared cache এই পাসে যোগ হয়নি; Vercel `/assets/*` immutable আগের মতো। সীমাবদ্ধতা ডকুমেন্টেড।

---

## C. Before vs After Performance

| Metric | Before | After | Status |
| --- | --- | --- | --- |
| First category render | Dropdown fast; home circles delayed | Prefetch + existing strip | PASS (code) |
| Homepage blank sections | Confirmed | Skeleton while pending; hide if true empty | PASS (code) |
| False “Showing 0” | Confirmed | Loading copy while pending | PASS (code) |
| Duplicate settings fetch | Confirmed on empty IDs | Skipped when IDs passed | PASS (code) |
| Desktop/Mobile Lighthouse | Prior V7 partial | NOT VERIFIED this pass | NOT VERIFIED |
| LCP / cold product render ms | Prior scripts exist | NOT VERIFIED this pass | NOT VERIFIED |
| Shop product count (local DEV) | Often 0 public-visible | Still 0 in browser check | DATA / NOT PRODUCT BUG |

পুনরাবৃত্তি: `npm run typecheck` PASS, `npm run lint` PASS (আগের warnings)। Full `perf:cold-lcp` / LHCI এই পাসে চালানো হয়নি।

---

## D. Changed Files

- `src/features/storefront/HomePage.tsx`
- `src/features/storefront/components/StorefrontPrefetch.tsx`
- `src/features/storefront/components/HomeFilteredProductSection.tsx`
- `src/features/storefront/components/HomeCustomSections.tsx`
- `src/features/storefront/components/CollectionHero.tsx`
- `src/features/storefront/components/ProductToolbar.tsx`
- `src/features/storefront/components/CategoryFilterBar.tsx`
- `src/features/storefront/components/RecommendedProducts.tsx`
- `src/features/storefront/components/RelatedProducts.tsx`
- `src/features/storefront/ShopPage.tsx`
- `src/features/storefront/CategoryPage.tsx`
- `src/features/storefront/SearchPage.tsx`
- `src/features/storefront/ProductDetailsPage.tsx`
- `src/features/storefront/hooks/useShopCatalog.ts`
- `src/features/storefront/lib/shop-utils.ts`
- `src/features/storefront/lib/home-section-ids.ts` *(new)*
- `src/features/storefront/storefront.service.ts`
- `docs/performance/COLD_LOAD_CATALOG_V4_REPORT_BN.md` *(this file)*

**DB migration:** নেই।

---

## E. Regression Report

| Area | Status |
| --- | --- |
| Homepage loading UX | PASS (code) |
| Category dropdown | Unchanged — PASS |
| Shop / category false empty | PASS (code) |
| Cart / wishlist / checkout | NOT VERIFIED (untouched) |
| SEO / RLS | NOT VERIFIED (untouched) |
| ERP | NOT VERIFIED |

---

## F. Deployment & Rollback

- **DEV:** কোড ইমপ্লিমেন্টেড; local typecheck/lint OK।
- **DB migration:** নেই।
- **Production:** Deploy করা হয়নি; অনুমোদন প্রয়োজন।
- **Rollback:** উপরের ফাইলগুলো পূর্ববর্তী কমিটে রিভার্ট।
- **বাকি:** Cold LCP/LHCI মেজারমেন্ট; পাবলিক ক্যাটালগে প্রোডাক্ট ভিজিবিলিটি (DEV-এ ০ প্রোডাক্ট দেখা গেছে — ডেটা/ভিজিবিলিটি, লোডিং বাগ নয়); shared edge cache আলাদা আর্কিটেকচার অনুমোদন ছাড়া যোগ করা হয়নি।
