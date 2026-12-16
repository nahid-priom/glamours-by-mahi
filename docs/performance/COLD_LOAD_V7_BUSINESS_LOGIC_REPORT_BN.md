# MAHI E-commerce V7.0 — ব্যবসায়িক লজিক সিঙ্ক ও স্টোরফ্রন্ট রিপোর্ট

**স্ট্যাটাস:** `DEV CODE IMPLEMENTED`  
**তারিখ:** 2026-12-15  
**Production deploy:** করা হয়নি  
**নতুন DB migration:** প্রয়োজন হয়নি (V6 GRANT 그대로)

---

## A. Category implementation

### কেন V6 শুধু Navbar ক্যাটাগরি দেখাত
V6 `HomeCategoriesStrip`-কে দ্রুত করতে `useMenuCategories` শেয়ার করেছিল। সেই কোয়েরি `show_in_menu=true` ফিল্টার করে — অর্থাৎ Navbar-এর জন্য সিলেক্টেড সাবসেট। ফলে Homepage-ও একই ৯টা ক্যাটাগরি দেখাত।

### এখন ফুল পাবলিক ক্যাটাগরি কীভাবে আসে
Homepage এখন `fetchShopFilterCategories` / `usePublicStorefrontCategories` ব্যবহার করে।  
Query key: `['storefront', 'shop-filter-categories']` (Shop filter-এর সাথে শেয়ার্ড)।  
`show_in_menu` উপেক্ষা করে সব active + non-deleted ক্যাটাগরি আনে।

**DEV DB প্রমাণ (read-only):**
| Metric | Count |
| --- | ---: |
| Navbar (`show_in_menu`) | 9 |
| সব active public categories | 165 |
| Publication-eligible products | 277 |
| Draft products | 3810 |

### Reuse
- Master service: বিদ্যমান `fetchShopFilterCategories`
- Navbar: অপরিবর্তিত `useMenuCategories` / `menu-categories`
- Prefetch: `StorefrontPrefetch` দুটো ক্যাশই ওয়ার্ম করে
- `products(count)` পুনরায় আনা হয়নি

### Homepage Category config সরানো
`HomepageSectionsPage` থেকে category multi-select / order UI সরানো হয়েছে।  
Enable + title রাখা হয়েছে। `category_ids` DB কলাম ডিলিট করা হয়নি (backward compatible)।

### Responsive carousel
সিঙ্গেল-রো horizontal carousel: মোবাইলে swipe (arrow নেই), desktop-এ Prev/Next (শুধু scrollable হলে)।  
কার্ডে শুধু ইমেজ + নাম — product count নেই।

### Empty categories
খালি/draft-only/OOS ক্যাটাগরিও দেখা যায়। ক্লিক করলে Category Product Page → skeleton → সফল খালি হলে genuine empty message।

---

## B. Product visibility implementation

### কেন Homepage-এ draft দেখা যেত
Curated `fetchPublishedProductsByIds` / PostgREST path-এ `status='active'` ও `published_at` ফিল্টার ছিল না; শুধু `is_active` + `is_public_visible`। Shop RPC কঠোর — তাই অমিল।

### Publication eligibility (কেন্দ্রীয়)
`src/features/storefront/utils/storefront-eligibility.ts`  
`Active lifecycle + is_public_visible + published_at + price > 0`

### Listing eligibility
`PublicationEligible AND HQ saleable stock > 0`  
Shop / Category / Search / New / Trending / Featured / Custom — এই মোড।

### Best Selling exception
শুধু PublicationEligible। স্টক ০ হলেও দেখা যায়; CTA: **Currently Unavailable**; Add to Cart বন্ধ।

### Direct Product Details
Active + public OOS → URL খোলা থাকে, Currently Unavailable, purchase বন্ধ।  
Draft/inactive → publication filter-এ পাবলিক fetch থেকে বাদ।

### Homepage Management selector
`listProducts({ status: 'active' })` + client safety filter।  
স্টক বাধ্যতামূলক নয়। UI: `Active · In Stock` / `Active · Out of Stock`।  
Saved selection স্বয়ংক্রিয় ডিলিট হয় না।

---

## C. Automatic synchronization

| Event | Public behavior | CMS selection |
| --- | --- | --- |
| Stock → 0 | Best Selling: Currently Unavailable; অন্য লিস্টিং: হাইড | সংরক্ষিত থাকে |
| Stock ফিরে আসে | লিস্টিং/পারচেজ আবার যোগ্য | পুনরায় সিলেক্ট লাগে না |
| Active → Draft | সব পাবলিক সারফেস থেকে বাদ | সিলেকশন রেকর্ড থাকে; নতুন সিলেক্টে আসে না |
| Draft → Active | Publication/listing নিয়ম অনুযায়ী ফিরে | সিলেক্টেবল হয় |

**ক্যাশ:** বিদ্যমান TanStack staleTime (হোম প্রোডাক্ট ~60s, ক্যাটাগরি ~5m)। ERP ব্রাউজারের local invalidate আলাদা স্টোরফ্রন্ট ভিজিটার আপডেট করে না — সার্ভার-সাইড eligibility + স্বাভাবিক stale refetch-ই ক্রস-ক্লায়েন্ট ফ্রেশনেস। নতুন high-frequency polling যোগ করা হয়নি।

---

## D. Performance results

| Metric | Result |
| --- | --- |
| Homepage Category Rendering | NOT VERIFIED (browser Lighthouse) — আর্কিটেকচার: products(count) নেই, আলাদা master query, early prefetch |
| Homepage First Product Rendering | NOT VERIFIED |
| Shop Page Product Rendering | NOT VERIFIED — কোডে সফল খালি RPC-তে full catalog fallback বন্ধ |
| Category Product Page Rendering | NOT VERIFIED |
| Product API response time | NOT VERIFIED |
| RPC fallback frequency | কোড ফিক্স: সফল `total_count: 0` আর fallback ট্রিগার করে না |
| Desktop/Mobile Lighthouse | NOT VERIFIED |
| LCP / CLS | NOT VERIFIED |

Unit test: `storefront-eligibility.test.ts` — 3/3 PASS.

---

## E. Changed files

### Modified
- `src/features/storefront/components/HomeCategoriesStrip.tsx`
- `src/features/storefront/components/HomeCustomSections.tsx`
- `src/features/storefront/components/StorefrontPrefetch.tsx`
- `src/features/storefront/components/ProductCard.tsx`
- `src/features/storefront/components/ProductInfoPanel.tsx`
- `src/features/storefront/components/FeaturedItemsEdit.tsx`
- `src/features/storefront/components/QuickViewModal.tsx`
- `src/features/storefront/ProductDetailsPage.tsx`
- `src/features/storefront/storefront.service.ts`
- `src/features/storefront/storefront.types.ts`
- `src/features/storefront/utils/map-catalog-product.ts`
- `src/features/storefront/repositories/storefront-catalog.repository.ts`
- `src/features/storefront/repositories/menu-categories.repository.ts`
- `src/features/website-settings/pages/HomepageSectionsPage.tsx`
- `src/features/website-settings/components/HomepageProductSectionFields.tsx`
- `src/features/website-settings/components/CustomSectionsFields.tsx`
- `src/features/website-settings/components/ShopByStyleFields.tsx`

### New
- `src/features/storefront/utils/storefront-eligibility.ts`
- `src/features/storefront/utils/storefront-eligibility.test.ts`
- `src/features/storefront/hooks/usePublicStorefrontCategories.ts`
- `docs/performance/COLD_LOAD_V7_BUSINESS_LOGIC_REPORT_BN.md`

### Reused
- `fetchShopFilterCategories`, `ProductCarousel` প্যাটার্ন, V6 anon GRANT, `get_storefront_catalog_page`

### Removed obsolete UI
- Homepage Management category multi-select / display-order controls

### Migrations
- নতুন নেই। V6 `20261215000040_storefront_anon_is_public_visible_grant.sql` অপরিবর্তিত।

---

## F. Verification report

| Item | Status |
| --- | --- |
| Homepage Category configuration removal | PASS (code) |
| Navbar category selection | PASS (untouched) |
| Homepage all-public-category carousel | PASS (code + DB: 165 vs menu 9) |
| Mobile swipe / no arrows | PASS (code) |
| Desktop arrows | PASS (code) |
| Empty category navigation | PASS (code — existing CategoryPage empty) |
| Category count removal | PASS |
| Shop product eligibility | PASS (code — RPC trusted + publication filters) |
| Best Selling availability | PASS (code + unit test) |
| Trending / New / Featured / Custom eligibility | PASS (code) |
| Homepage Management Product Selector | PASS (code) |
| Stock-out / Restock sync | PASS (code logic) — cross-browser timing NOT VERIFIED |
| Draft product exclusion | PASS (code + unit test) |
| Direct Product Details | PASS (code) |
| Cart / checkout validation | NOT VERIFIED (server path অপরিবর্তিত) |
| POS Sales / Inventory | PASS (অপরিবর্তিত) |
| Anonymous security | PASS (no new grants; V6 grant preserved) |
| Cold-load performance | NOT VERIFIED (browser) — architecture preserved |
| SEO | NOT VERIFIED (URLs/slugs অপরিবর্তিত; OOS copy আপডেট) |

---

## G. Deployment status

- **DEV implementation:** কোড সম্পন্ন; unit test PASS  
- **DEV migration:** নতুন migration নেই  
- **Production deploy:** করা হয়নি (অনুমোদন বাকি)  
- **Linked Supabase note:** CLI target `production` লেবেল দেখায় — এই সেশনে শুধু read-only SQL চালানো হয়েছে; কোনো schema write করা হয়নি  
- **Remaining:** Browser cold-load / Lighthouse পরিমাপ; স্টক ট্রানজিশন ম্যানুয়াল QA  
- **Rollback:** তালিকাভুক্ত ফাইল revert করুন; DB rollback লাগে না

---

**ONE SOURCE OF TRUTH:** `storefront-eligibility.ts` + `get_storefront_catalog_page`  
**ZERO DUPLICATION:** Navbar vs Homepage আলাদা query key / dataset  
**CORRECT VISIBILITY:** Draft বাদ; Best Selling-এ OOS = Currently Unavailable  
**AUTOMATIC STOCK SYNC:** লিস্টিং eligibility স্টক-ভিত্তিক; CMS সিলেকশন সংরক্ষিত
