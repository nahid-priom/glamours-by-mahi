# MAHI — ব্রাঞ্চ স্টক ও অনলাইন ফulfillment অডিট (Read-only)

**তারিখ:** 2026-12-15  
**স্কোপ:** Investigation only — কোনো কোড/DB/স্টক পরিবর্তন নেই  
**ডেটা সোর্স:** linked Supabase read-only SQL + migration/source audit

---

## সারাংশ (Confirmed)

পাবলিক E-commerce **শুধু Head Office (`is_central = true`) saleable স্টক** দেখে।  
Showroom 01-এ Active + In Stock থাকলেও HQ saleable = 0 হলে Shop Page-এ আসে না।

---

## 1. Current website stock source — **IMPLEMENTED (HQ only)**

### Fulfillment branch নির্বাচন
সব পাবলিক ক্যাটালগ পাথে একই নিয়ম:

```sql
ORDER BY b.is_central DESC, b.created_at ASC
LIMIT 1
```

| Layer | File / RPC | Behavior |
| --- | --- | --- |
| Shop catalog RPC | `get_storefront_catalog_page` (`20261215000030_…`) | HQ branch → সেই ব্রাঞ্চের `stock_locations.location_type='saleable'` |
| PostgREST / curated map | `get_storefront_fulfillment_context` (`20260315000143_…`) | একই HQ নিয়ম + HQ location IDs |
| Client stock map | `storefront-catalog.repository.ts` `mapRawProduct` | শুধু fulfillment location-এর `quantity - qty_reserved` |

**Runtime branches (confirmed):**

| Branch | Code | is_central |
| --- | --- | --- |
| Head Office | HQ | **true** ← storefront uses this |
| Showroom 01 | BNG | false |
| Showroom 02 | JAM | false |
| Showroom 03 | GP | false |
| Showroom 04 | MTJ | false |

Fulfillment branch ID used: `bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1` (Head Office).  
Hardcoded configurable setting **নেই** — `is_central` ফ্ল্যাগ + created_at টাইব্রেক।

### Saleable stock হিসাব
`greatest(quantity - qty_reserved, 0)` শুধু selected branch-এর saleable location(s)-এ।  
HQ location: `HQ Saleable Floor`.

### Product Active status
**Global** (`products.status`, `products.is_active`) — ব্রাঞ্চ-স্পেসিফিক নয়। Confirmed.

### Homepage sections (Best Selling / Trending / New / Featured / Custom)
একই `get_storefront_fulfillment_context` → **একই HQ stock source**।  
V7 Best Selling OOS exception শুধু HQ stock=0-কে “Currently Unavailable” রাখে; Showroom স্টক সেখানেও গণনা হয় না।

---

## 2. Product visibility rules (current)

Shop / normal listings (conceptual, post-V7):

1. `is_active` + `is_public_visible` + `status=active` + `published_at` not null  
2. **AND** HQ saleable stock > 0  
3. **AND** effective selling price > 0 (HQ branch pricing)

Showroom-only stock এই গেট পাস করে না।

---

## 3. কেন Showroom 01 প্রোডাক্ট মিসিং — **Confirmed**

### Runtime aggregates (publication-eligible products)

| Metric | Count |
| --- | ---: |
| Publication-eligible | 277 |
| + HQ saleable stock | **2** |
| + Showroom 01 saleable stock | 261 |
| SR1 stock আছে কিন্তু HQ নেই → Shop-এ আসে না | **260** |

### Sample products (Active + public + HQ=0 + SR1>0) — স্ট্যাটাস/স্টক পরিবর্তন করা হয়নি

| Product | SKU | HQ saleable | SR1 saleable | Catalog RPC-এ আসবে? |
| --- | --- | ---: | ---: | --- |
| Kusum Fancy Ston Tip | AMAR-414836 | 0 | 85 | **false** |
| Roopam Sticker Bindi Tip | AMAR-414854 | 0 | 62 | **false** |
| Fency Color Finger Ring | AMAR-418619 | 0 | 47 | **false** |

`would_appear_in_catalog_rpc = false` কারণ HQ saleable CTE-তে available > 0 নেই।  
Anon HTTP response আলাদাভাবে কল করা হয়নি (CLI role-এ RPC EXECUTE denied); **একই SQL গেট RPC-এর সাথে মিলিয়ে confirmed**।

---

## 4. Existing fulfillment branch configuration — **NOT IMPLEMENTED** (ecommerce settings)

খোঁজা হয়েছে: website-settings, org settings, dedicated ecommerce fulfillment config।

| Feature | Status |
| --- | --- |
| Online fulfillment branch settings UI | **NOT IMPLEMENTED** |
| Configurable default fulfillment branch (storefront) | **NOT IMPLEMENTED** |
| Multiple fulfillment branches for public shop | **NOT IMPLEMENTED** |
| Branch-wise E-commerce visibility settings | **NOT IMPLEMENTED** |
| Automatic/manual fulfillment branch assignment for public catalog | **NOT IMPLEMENTED** (শুধু `is_central` implicit) |

`branches.is_central` ERP branch মাস্টার ফ্ল্যাগ — Inventory UI-তে Head Office চিহ্নিত করতে ব্যবহৃত; storefront config স্ক্রিন নয়।

Staff online order (`create_staff_online_order`) payload-এ `branch_id` নিতে পারে — এটা **পাবলিক শপ ক্যাটালগ** নয়।

---

## 5. Online order branch assignment — **IMPLEMENTED (HQ for public web)**

| Step | Behavior | Status |
| --- | --- | --- |
| Checkout validation | `place_online_order` → HQ saleable location; `_reserve_inventory` insufficient হলে fail | **IMPLEMENTED** |
| Branch on sale create | `sales.branch_id` = HQ (`is_central DESC`) | **IMPLEMENTED** |
| Stock reserved | HQ saleable location; `qty_reserved` ↑; `inventory_reservations` | **IMPLEMENTED** |
| Stock deducted | `fulfil_online_order` → `_adjust_inventory` on **sale.branch_id** (HQ for web) | **IMPLEMENTED** |
| Change fulfillment branch after place | `assign_online_order` শুধু `tele_salesman_id` সেট করে — branch বদলায় না | **NOT IMPLEMENTED** |
| Fulfil from showroom (public web order) | Web order HQ-তে বাঁধা; split/multi-branch নেই | **NOT IMPLEMENTED** |
| Staff/moderator order from chosen branch | `create_staff_online_order` + `branch_id` / profile default | **PARTIAL** (staff path only) |
| Split fulfillment | — | **NOT IMPLEMENTED** |

Checkout payload-এ branch পাঠানো হয় না (`storefront-orders.repository.ts` → `place_online_order`)।

UI note: Order success — “Stock will be deducted when the shop fulfils it — not at checkout” (reserve at place, deduct at fulfil) — **Confirmed** in code/copy.

---

## 6. Relevant paths

| Kind | Path |
| --- | --- |
| Catalog RPC | `supabase/migrations/20261215000030_public_50_storefront_visibility.sql` → `get_storefront_catalog_page` |
| Fulfillment context | `supabase/migrations/20260315000143_storefront_fulfillment_context.sql` |
| Place / reserve / fulfil | `supabase/migrations/20260315000034_online_order_reserve_and_fulfil.sql` |
| Staff online order | `supabase/migrations/20260315000080_online_order_approve_rpc.sql` |
| Client stock map | `src/features/storefront/repositories/storefront-catalog.repository.ts` |
| Checkout | `src/features/storefront/checkout.service.ts`, `storefront-orders.repository.ts` |
| Online orders admin | `src/features/sales/repositories/online-orders.repository.ts`, `/sales/online-orders` |
| Tables | `branches`, `stock_locations`, `inventory_balances`, `inventory_reservations`, `sales`, `products` |

---

## 7. Confirmed vs Assumptions

| Item | Classification |
| --- | --- |
| Website uses only HQ saleable stock | **Confirmed** |
| Showroom 01 stock ignored by Shop catalog | **Confirmed** (260 pub products SR1-only) |
| Product Active is global | **Confirmed** |
| No ecommerce fulfillment-branch settings UI | **Confirmed** (code search) |
| Public order assigned to HQ + reserve/deduct HQ | **Confirmed** (RPC source) |
| Anon PostgREST live HTTP for 3 SKUs | **NOT VERIFIED** (CLI cannot EXECUTE RPC; SQL gate equivalent used) |
| Whether HQ currently has only 2 sellable pub products due to ops data | **Confirmed count**; root cause of data distribution is ops/inventory, not investigated further |

---

## Status legend applied

- Website stock source HQ-only: **IMPLEMENTED**
- Multi-branch public catalog: **NOT IMPLEMENTED**
- Configurable fulfillment branch: **NOT IMPLEMENTED**
- Online order HQ reserve/deduct: **IMPLEMENTED**
- Change web order fulfillment branch: **NOT IMPLEMENTED**
- Split fulfillment: **NOT IMPLEMENTED**
