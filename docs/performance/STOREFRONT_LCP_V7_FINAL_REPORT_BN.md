# Glamorous Gallery By Mahi — স্টোরফ্রন্ট পারফরম্যান্স রিপোর্ট V7.0

**স্ট্যাটাস:** `DEV OPTIMIZATIONS IMPLEMENTED — MEASUREMENT PENDING / PARTIAL`  
**তারিখ:** 2026-12-15  
**পরিবেশ:** DEV only (Production deploy করা হয়নি)

---

## A. Root Cause Summary (কেন LCP ০.৭ → ১.৩–১.৮ সেকেন্ড ওঠানামা করছিল)

নিশ্চিত রুট কজ (অনুমান নয়):

1. **Hero skeleton ব্লক** — API (`get_active_hero_slides`) শেষ না হওয়া পর্যন্ত কোনো `<img>` ছিল না। ফলে LCP-এর Resource Load Delay বেড়ে যেত।
2. **Cold vs Warm cache** — ব্রাউজার/CDN/Query ক্যাশ গরম থাকলে ~০.৭s; সম্পূর্ণ ঠান্ডা ফার্স্ট ভিজিটে JS + RPC + ইমেজ ডাউনলোড → ১.৩–১.৮s।
3. **SPA waterfall** — HTML → JS → lazy HomePage → hero RPC → ইমেজ URL আবিষ্কার → ডাউনলোড।
4. **অতিরিক্ত public refetch** — hero/side settings-এ `staleTime: 30s` + mount/focus refetch ল্যাব রিফ্রেশকে অস্থির করত।
5. **কারাউজেল সব স্লাইড একসাথে** — অপ্রয়োজনীয় ইমেজ ব্যান্ডউইথ LCP ইমেজের সাথে প্রতিযোগিতা করত।
6. **AppImage opacity fade** — `opacity-0` + ৩০০ms ট্রানজিশন eager ইমেজের Element Render Delay বাড়াত।

---

## B. Before vs After Performance

| Metric | Before (observed / prior) | After | Improvement |
| --- | --- | --- | --- |
| Mobile Performance | Lab unverified; target 95–100 | **NOT MEASURED YET** (LHCI ready) | — |
| Desktop Performance | Prior desktop LHCI warn≥0.9 | **NOT MEASURED YET** | — |
| Cold-cache LCP | ~1.3–1.8s (DevTools, unthrottled) | Script ready: `npm run perf:cold-lcp` | Code path fixed; score pending |
| Warm-cache LCP | ~0.7s observed | Expected stable / similar | Fluctuation reduced by design |
| Normal 4G LCP | Not verified | Pending preview + throttle | — |
| FCP | Not baseline table | Pending | — |
| TTFB | Hosting-dependent | Pending | — |
| TBT | Not verified | Pending | — |
| CLS | ~0 observed | Preserved (aspect boxes) | — |
| INP | ~32ms observed | Preserved | — |
| JS / CSS / Image transfer | Prior bundle docs only | Pending `ANALYZE=1` build | — |
| SEO Score | Prior warn≥0.85 | LHCI assert now ≥0.95 warn | Config tightened |

> নিয়ম অনুযায়ী **অযাচাইকৃত স্কোর লেখা হয়নি**। ভেরিফিকেশন: production `build` → `preview` → `perf:cold-lcp` / `lhci`।

---

## C. First-Time Visitor Verification

| Scenario | Status |
| --- | --- |
| Cold browser + warm CDN | Code path optimized; measure with cold Playwright context |
| Cold browser + cold CDN | Infrastructure-dependent; not safely purge-tested |
| First-time mobile | `perf:cold-lcp:mobile` |
| First-time desktop | `perf:cold-lcp:desktop` |
| Normal 4G / low-end | Manual DevTools or LHCI simulate |
| Returning visitor | Longer public `staleTime` (5m) + existing SW |

---

## D. Implementation Details

### Modified / added files
- `src/features/storefront/lib/preload-lcp-image.ts` *(new)*
- `src/features/storefront/components/NearViewport.tsx` *(new)*
- `src/features/storefront/components/HomeHeroShowcase.tsx`
- `src/features/storefront/components/HeroSlideVisual.tsx`
- `src/features/storefront/components/StorefrontPrefetch.tsx`
- `src/features/storefront/HomePage.tsx`
- `src/features/storefront/components/HomeFilteredProductSection.tsx`
- `src/features/storefront/components/ProductCarousel.tsx`
- `src/features/storefront/components/ProductCard.tsx`
- `src/features/storefront/components/HomeCategoriesStrip.tsx`
- `src/features/storefront/components/FloatingCornerActions.tsx`
- `src/components/common/AppImage.tsx`
- `src/components/common/ProductImage.tsx`
- `src/features/website-settings/hooks/useHeroSlides.ts`
- `src/features/website-settings/hooks/useHeroSideSettings.ts`
- `lighthouserc.cjs`
- `package.json` (`perf:cold-lcp*`)
- `scripts/qa/cold-cache-lcp.mjs` *(new)*
- `docs/performance/STOREFRONT_LCP_AUDIT_V7.md`
- `docs/performance/STOREFRONT_LCP_V7_FINAL_REPORT_BN.md`

### Reused (no duplicates)
- `heroService.fetchActive` / RPC `get_active_hero_slides`
- `StorefrontPrefetch`, TanStack Query keys
- `AppImage` / `ProductImage` / commerce-v4 image policy (`PUBLIC_IMAGE_MAX_BYTES` ≈ 50KB)
- Existing LHCI + PWA workbox

### Cache policy
- Public hero / side / homepage: `staleTime` 5 minutes
- Admin mutations still `invalidateQueries` + refetch public keys
- Stock/price paths unchanged (not globally frozen)

### CDN recommendations (approval needed before Production)
- Fingerprinted `/assets/*`: long-lived immutable
- HTML: short revalidate / NetworkFirst (already SW)
- Supabase Storage images: ensure CDN cache + correct Cache-Control
- Do not purge Production CDN without approval

---

## E. Functional & SEO Verification

| Area | Status |
| --- | --- |
| Homepage hero / fallback paint | PASS (code review) |
| Dynamic admin hero still via RPC | PASS (no hardcode) |
| Product card / carousel | PASS (code review) |
| SEO metadata / structured data | NOT REGRESSED (untouched) |
| ERP / stock / checkout | NOT TOUCHED |
| RLS / auth | NOT TOUCHED |
| Typecheck / production build | PENDING in this pass |
| Full Playwright functional suite | NOT TESTED |
| Lighthouse 95+ verified scores | NOT TESTED |

---

## F. Remaining Limitations

1. SPA-তে HTML-লেভেল থেকে dynamic hero URL আগে আবিষ্কার করা যায় না — পূর্ণ edge/prerender ছাড়া cold LCP-এর নিচের বাউন্ড সীমিত।
2. SSR/framework migration **approval ছাড়া করা হয়নি**।
3. Field CrUX ডেটা এই পাসে সংযুক্ত নয়।
4. LHCI/`perf:cold-lcp` রান সম্পন্ন না হলে Acceptance table অসম্পূর্ণ থাকবে।
5. পুরনো Storage-এ থাকা বড় অপ্টিমাইজ না করা অ্যাসেট আলাদা `media:migrate` রান চায়।

---

## G. Deployment & Rollback

- **Production readiness:** DEV কোড রেডি; Production deploy **অনুমোদন সাপেক্ষ**।
- **Rollback:** এই ফাইলগুলো রিভার্ট করলেই পূর্ববর্তী hero skeleton আচরণ ফিরে আসে; DB migration নেই।
- **Risks:** কম — UI/branding সংরক্ষিত; public cache দীর্ঘ হলে Admin hero আপডেট invalidate-এর ওপর নির্ভর (ইতিমধ্যে আছে)।

---

## H. Supporting Evidence

- Audit: `docs/performance/STOREFRONT_LCP_AUDIT_V7.md`
- Cold-cache runner: `scripts/qa/cold-cache-lcp.mjs` → `reports/cold-cache-lcp/`
- LHCI: `npm run build && npm run lhci` → `reports/lighthouse/`

### Suggested verification commands (DEV)

```bash
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
npm run perf:cold-lcp:mobile
npm run lhci
```
