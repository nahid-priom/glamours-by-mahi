# MAHI Cold-Load V6.0 — রুট কজ রেজোলিউশন রিপোর্ট

**স্ট্যাটাস:** `DEV IMPLEMENTED — BUSINESS RULE PARTIALLY PENDING`  
**তারিখ:** 2026-12-15  
**পরিবেশ:** DEV only (`localhost:5173` + linked Supabase)  
**Production deploy:** করা হয়নি

---

## 1. Confirmed Product Catalog root cause

1. **Anon column GRANT গ্যাপ:** `products.is_public_visible` RLS/SELECT-এ ব্যবহার হয়, কিন্তু `20260315000119` anon allow-list-এ কলামটি ছিল না → curated/PostgREST `PRODUCT_SELECT` ও `products(count)` embed-এ **42501**.
2. **RPC eligibility:** `get_storefront_catalog_page` চায় `status='active'` + HQ saleable stock। HQ স্টকের বেশিরভাগ `draft`-এ; অনেক `active` স্টক অন্য ব্রাঞ্চে → RPC প্রায় খালি (আগে ০; ভেরিফাইতে মাঝে ১ দেখা গেছে)।
3. GRANT ঠিক হওয়ার পর PostgREST curated/fallback চলে → হোমপেজে কিছু প্রোডাক্ট দেখা যায়; শপ ফুল-ক্যাটালগ ফলব্যাকে ধীর (~২৫s এক রানে) কিন্তু ডেটা আসে।

## 2. Confirmed Homepage Category root cause

`HomeCategoriesStrip` আলাদা কোয়েরি `fetchHomeCategoryCircles` ব্যবহার করত যা:

- `products(count)` embed করে (products টেবিল privilege প্রয়োজন)
- anon-এ **42501** → স্ট্রিপ ফেল/খালি
- Navbar `useMenuCategories` একই ব্যর্থতা ছাড়াই ~৯ ক্যাটাগরি রেন্ডার করত

**রানটাইম প্রমাণ (fix আগে):** `menuN: 9`, `homeCirclesErr: permission denied for table products`

## 3. কেন Navbar দ্রুত

লেআউট মাউন্ট + `['storefront','menu-categories']` + products embed নেই।

## 4. কেন POS/Inventory দ্রুত

Authenticated + ব্রাঞ্চ-স্কোপড RPC; anon column GRANT/HQ draft mismatch প্রভাবিত করে না।

## 5. কেন V4 ব্যর্থ

V4 শুধু React loading/hide UX ঠিক করেছে; 42501 ও RPC eligibility ঠিক করেনি। খালি/এররকে silent hide করেছে।

## 6. Anonymous permission correction

Migration: `supabase/migrations/20261215000040_storefront_anon_is_public_visible_grant.sql`  
DEV DB-তে applied: `anon_can_select_flag: true`  
শুধু `GRANT SELECT (is_public_visible)` — unrestricted table grant নয়।

## 7. Category reuse

`HomeCategoriesStrip` + `HomeCustomSections` এখন `useMenuCategories` শেয়ারড ক্যাশ ব্যবহার করে।  
`StorefrontPrefetch` `menu-categories` early prefetch করে।  
products(count) ডিপেন্ডেন্সি সরানো হয়েছে।

## 8–9. Product + loading changes

- Curated fetch fail → soft fallthrough (throw নয়)
- `HomeFilteredProductSection`: error ≠ empty; Retry UI
- Genuine empty এখনও hide (merchandising policy)

## 10. Changed files / migration

| File | Change |
| --- | --- |
| `supabase/migrations/20261215000040_storefront_anon_is_public_visible_grant.sql` | new |
| `src/features/storefront/components/HomeCategoriesStrip.tsx` | menu-categories reuse |
| `src/features/storefront/components/HomeCustomSections.tsx` | menu-categories + error |
| `src/features/storefront/components/HomeFilteredProductSection.tsx` | error/retry |
| `src/features/storefront/HomePage.tsx` | error props |
| `src/features/storefront/components/StorefrontPrefetch.tsx` | menu prefetch |
| `src/features/storefront/storefront.service.ts` | curated try/catch |
| `docs/performance/COLD_LOAD_V6_RESOLUTION_REPORT_BN.md` | this report |

## 11. Before vs After (DEV anon runtime)

| Metric | Before (V5) | After (V6 DEV) | Status |
| --- | --- | --- | --- |
| `is_public_visible` anon SELECT | 42501 | OK (`flag: true`) | PASS |
| Homepage category strip | fail / blank (`products(count)`) | 9 cards + View All | PASS |
| Curated `getBestSellers(ids)` | 42501 | n≥1, no permission error | PASS |
| Homepage ৳ prices visible | 0 | 11 (sample) | PASS |
| False “Showing 0” while pending | fixed in V4 | preserved | PASS |
| Catalog RPC `total_count` | 0 | 0–1 (eligible set still tiny) | FAIL / business |
| Shop first page latency | N/A / empty | ~25s full fallback once (787 total) | FAIL (perf) |
| Desktop/Mobile Lighthouse | — | NOT VERIFIED | NOT VERIFIED |
| Duplicate menu vs circles request | yes | shared menu key | PASS |

## 12. Pending business decisions (অনুমোদন ছাড়া করা হয়নি)

1. HQ-তে স্টক থাকা **`draft` + `published_at`** প্রোডাক্ট কি পাবলিক RPC-এ আসবে (`status` রুল শিথিল)?  
2. নাকি সেগুলো **`status='active'`** করে পাবলিশ ওয়ার্কফ্লো দিয়ে ঠিক করবেন?  
3. Storefront fulfillment কি শুধু HQ, নাকি অন্য ব্রাঞ্চ স্টক দেখাবে?

এগুলো ছাড়া RPC-ভিত্তিক দ্রুত শপ ক্যাটালগ পূর্ণ হবে না।

## 13. Regression

| Area | Status |
| --- | --- |
| Homepage categories | PASS (DEV) |
| Navbar categories | PASS (reused, untouched mega-menu) |
| Homepage product carousels | PASS (partial data) |
| Shop listing | PARTIAL (works, slow when RPC empty) |
| POS / Inventory | NOT VERIFIED (কোড অপরিবর্তিত) |
| SEO | NOT VERIFIED |
| RLS bypass | PASS (no bypass) |

## 14–16. Deploy / rollback

- **DEV:** কোড + GRANT migration applied on linked DB.  
- **Production:** Not deployed.  
- **Rollback:** revert listed files; `REVOKE SELECT (is_public_visible) ON TABLE public.products FROM anon;`  
- **Blockers:** publication/status/HQ stock policy; shop cold path still slow when RPC near-empty.
