# MAHI Cold-Load V5.0 — রুট কজ ইনভেস্টিগেশন রিপোর্ট

**স্ট্যাটাস:** Investigation only (কোড/DB পরিবর্তন করা হয়নি)  
**তারিখ:** 2026-12-15  
**টেস্ট এনভায়রনমেন্ট:** `npm run dev` → `http://localhost:5173` (V4 সোর্স HMR-এ চলছে)  
**রানটাইম:** Cursor browser + CDP + service-role readonly DB probe

---

## A. Confirmed Root Cause (নিশ্চিত)

পাবলিক স্টোরফ্রন্টে প্রোডাক্ট খালি/দেরি — **মূলত ডেটা-গেট ও API ব্যর্থতা**, V4-এর skeleton/loading state বাগ নয়।

### 1) Catalog RPC শূন্য রেসপন্স দেয় (প্রাথমিক)

`get_storefront_catalog_page` রানটাইমে:

| মেট্রিক | মান | প্রমাণ |
| --- | --- | --- |
| RPC সময় | ~270–500 ms | CDP resource timing + anon RPC call |
| `total_count` | **0** | Browser anon + service-role |
| `items.length` | **0** | একই |

RPC শর্ত (`20261215000030_public_50_storefront_visibility.sql`):

- `is_active`, `is_public_visible`, `published_at`
- **`coalesce(p.status, 'active') = 'active'`**
- HQ/central saleable লোকেশনে available stock > 0
- `resolve_effective_price(...) > 0`

ডেটাবেস বাস্তবতা (service-role readonly):

| ফ্যাক্ট | সংখ্যা |
| --- | --- |
| মোট প্রোডাক্ট | 4087 |
| `is_public_visible = true` | 4087 |
| `is_active` + `published_at` | 3528 |
| `status = 'active'` (অন্যান্য শর্তসহ) | **276** |
| `status = 'draft'` কিন্তু অন্যথায় eligible | **3252** |
| HQ saleable-এ `status=active` প্রোডাক্টের স্টক | **0** |
| HQ saleable স্টক নমুনা | প্রায় সব **`draft`** |
| `status=active` স্টক (BNG লোকেশন নমুনা) | আছে (অন্য ব্রাঞ্চ) |

**সিদ্ধান্ত:** স্টোরফ্রন্ট fulfillment = HQ (`bbbb…bbb1`). HQ-তে যে স্টক আছে সেগুলো `draft`; যেগুলো `active` তাদের স্টক অন্য ব্রাঞ্চে → RPC ফলাফল **০**।

### 2) PostgREST fallback anon-এ ভেঙেছে (দ্বিতীয় গেট)

হোমপেজ curated ID পাথ `fetchPublishedProductsByIds` → `PRODUCT_SELECT` (`storefront-catalog.repository.ts`) তে **`is_public_visible`** কলাম আছে।

কিন্তু `20260315000119_public_security_hardening.sql` anon-কে products-এ **column-level GRANT** দিয়েছে — সেই তালিকায় **`is_public_visible` নেই** (কলাম পরে যোগ)।

রানটাইম (anon, no session):

```text
getBestSellers(ids) → 42501 permission denied for table products
  details: GRANT SELECT ON public.products TO anon
getShopProducts(...) → একই error (RPC খালি হলে fallback)
getBestSellers([]) → RPC → [] (error নয়, শুধু খালি)
```

সাধারণ `select('id,name,status')` কাজ করে; `product_images` / পূর্ণ `PRODUCT_SELECT` fail করে।

### 3) কেন V4 “ব্যর্থ” মনে হচ্ছে

V4 যা করেছে (সোর্সে আছে, DEV-এ চলছে):

- `isPending` + skeleton gating
- `StorefrontPrefetch` carousel prefetch
- false “Showing 0” loading copy
- খালি হলে সেকশন `return null`

V4 যা **সমাধান করেনি**:

- RPC-এর `status=active` + HQ-stock মিল
- anon column GRANT vs `is_public_visible`
- আসল প্রোডাক্ট পেলোড

ফল: API ~৩০০–৫০০ms-এ **সফল খালি/এরর** → স্কেলিটন হয় খুব কমক্ষণ বা দেখা যায় না → V4 খালি সেকশন হাইড করে → ইনকগনিটোতে “ফাঁকা” মনে হয়।

---

## B. কেন POS / Inventory ~২ সেকেন্ডে লোড হয়

| | POS / Inventory | Public Storefront |
| --- | --- | --- |
| রোল | `authenticated` (ফুল কলাম অ্যাক্সেস) | `anon` (সীমিত column GRANT) |
| API | `get_pos_catalog_page` / inventory RPCs | `get_storefront_catalog_page` (+ ভাঙা PostgREST fallback) |
| স্টক স্কোপ | ইউজারের **নির্বাচিত ব্রাঞ্চ** (যেমন BNG-এ active স্টক আছে) | সবসময় **HQ fulfillment** |
| `status` | POS RPC-এও `status=active` আছে — কিন্তু যে ব্রাঞ্চে active স্টক আছে সেখানে রেজাল্ট আসে | HQ-তে active স্টক ০ |
| পেলোড | সরু RPC পেজ (~২৪/২০) | RPC খালি; fallback মোটা `PRODUCT_SELECT` যা anon-এ fail |

**Assumption নয়:** POS-এ ইউজার যে ব্রাঞ্চ ব্যবহার করেন সেখানে `status=active` + স্টক থাকতে পারে; স্টোরফ্রন্ট HQ-তে সেই কম্বিনেশন নেই।

---

## C. কেন All Categories Dropdown দ্রুত

- `useMenuCategories` → `categories` টেবিল (প্রোডাক্ট status/stock নয়)
- `StoreHeader` লেআউট মাউন্টে চলে (`~689ms` script), lazy `HomePage`-এর আগে
- রানটাইম: categories select OK; ~১৬৫ ক্যাটাগরি

হোম ক্যাটাগরি স্ট্রিপ ভারী (settings + counts) কিন্তু মেনু আলাদা হালকা পাথ।

---

## D. Missing skeletons — নিশ্চিত কারণ

1. **Lazy `HomePage`** (`lazy.tsx` + double Suspense layout/page) — সেকশন স্কেলিটন শুধু HomePage chunk মাউন্টের পর (~1012ms script start)। তার আগে শুধু `StorefrontLoader` বা হিরো শেল।
2. **ডেটা দ্রুত “সফল খালি”** — RPC ~৩০০ms-এ `[]` → `isPending` false → স্কেলিটন বন্ধ।
3. **V4 `HomeFilteredProductSection`:** `!loading && products.length === 0 → return null` — হেডার+স্কেলিটনও উধাও → ফাঁকা গ্যাপ।
4. Curated পাথ **throw** করলে UI error state না দেখিয়ে খালি/হাইড হতে পারে।

নতুন skeleton কম্পোনেন্ট যোগ করলে এই ডেটা-গেট ঠিক হবে না।

---

## E. রেন্ডারিং টাইমলাইন (localhost cold, cache disabled)

| ঘটনা | ~ms (nav relative) |
| --- | --- |
| TTFB / responseStart | ~11 |
| domInteractive | ~32 |
| DCL / load | ~540 |
| StorefrontLayout chunk | ~567 |
| Header / menu-categories scripts | ~689 |
| HomePage lazy chunk | ~1012 |
| `get_storefront_catalog_page` start | ~1180 (dur ~272) |
| categories fetch | ~1303 |
| homepage_settings | ~1476 |
| Best Selling header / ৳ price | **কখনো আসেনি** (খালি/হাইড) |
| Skeleton samples (পরে) | **0** |

বিলম্ব **API স্লোনেস নয়** (RPC দ্রুত)। বিলম্ব/ফাঁকা = **০ আইটেম + fallback fail + lazy mount + empty hide**।

---

## F. V4 কোড কি সত্যি রান হচ্ছে?

| চেক | ফলাফল |
| --- | --- |
| সোর্সে V4 (`isPending`, `home-section-ids`, prefetch) | আছে |
| Vite DEV HMR | টার্মিনালে V4 ফাইল আপডেট লগ |
| Browser-এ `home-section-ids` import | লোড হয়েছে |
| Production deploy | এই ইনভেস্টিগেশনে verify হয়নি — ইনকগনিটো যদি **production URL** হয়, V4 সেখানে নাও থাকতে পারে |

---

## G. Reuse করা যায় এমন লজিক

- POS-স্টাইল **একটি bounded RPC** (ইতিমধ্যে `get_storefront_catalog_page`)
- Header `useMenuCategories` মাউন্ট/ক্যাশ প্যাটার্ন
- `StorefrontPrefetch` early warm-up (ডেটা ঠিক হলে কাজে লাগবে)
- V4 loading-state ফিক্স রাখা উচিত (সেকেন্ডারি UX)

---

## H. Recommended Targeted Plan (শুধু সুপারিশ — এখন ইমপ্লিমেন্ট নয়)

1. **ডেটা/বিজনেস রুল ক্ল্যারিফাই (অনুমোদন লাগবে)**  
   - স্টোরফ্রন্টে `status='draft' + published_at` কি বিক্রয়যোগ্য? নাকি স্টকযুক্ত প্রোডাক্ট `status` → `active` করতে হবে?  
   - নাকি fulfillment ব্রাঞ্চ/লোকেশন ভুল?
2. **Anon column GRANT আপডেট** — `is_public_visible` (এবং PRODUCT_SELECT-এর অন্য নতুন কলাম) anon SELECT-এ যোগ; অথবা card-query থেকে সেই কলাম বাদ দিয়ে RPC-only।
3. **RPC ফলাফল যাচাই** — status/stock ঠিক হলে `total_count > 0` না হওয়া পর্যন্ত UI অপ্টিমাইজেশন অর্থহীন।
4. **তারপর** lazy HomePage / skeleton timing (V4-এর উপর) ট্যুন করা।
5. Production vs DEV বিল্ড আলাদা করে যাচাই।

প্রত্যাশিত ইমপ্রুভমেন্ট (ডেটা গেট ঠিক হলে): প্রথম প্রোডাক্ট রেন্ডার মূলত RPC+image (~0.5–2s লক্ষ্য)।  
সীমা: SPA + signed images + HQ stock নীতি অপরিবর্তিত থাকলে কিছু পণ্য ইচ্ছাকৃতভাবে লুকানো থাকবে।

---

## I. Assumptions vs Confirmed

| বিষয় | স্ট্যাটাস |
| --- | --- |
| RPC `total_count = 0` | Confirmed |
| HQ stock vs `draft` / `active` mismatch | Confirmed |
| Curated `getBestSellers(ids)` → 42501 | Confirmed (anon) |
| V4 সোর্স DEV-এ আছে | Confirmed |
| ইউজারের Incognito = production URL? | **Not verified** |
| POS ইউজার কোন ব্রাঞ্চ ব্যবহার করেন | **Inferred** (BNG-এ active স্টক আছে) |
| Lighthouse স্কোর এই পাস | Not measured |

---

## J. Relevant Files

- `src/features/storefront/HomePage.tsx` (V4 loading)
- `src/features/storefront/components/HomeFilteredProductSection.tsx` (empty hide)
- `src/features/storefront/storefront.service.ts` / `repositories/storefront-catalog.repository.ts`
- `supabase/migrations/20261215000030_public_50_storefront_visibility.sql` (RPC status filter)
- `supabase/migrations/20260315000119_public_security_hardening.sql` (anon column GRANT)
- `src/features/storefront/hooks/useMenuCategories.ts` (fast reference)
- `src/features/pos/hooks/use-pos-catalogue.ts` (fast reference)
