**Mahi Imports ERP V5.0 — Smart Business Dashboard & Automation**

**Glamours Gallery by Mahi**\
Developed by Code Bondhu IT

বর্তমান ERP Dashboard এবং Niha-এর দেওয়া Requirements অনুযায়ী আমার পরিকল্পনা হচ্ছে, Dashboard-কে শুধু একটি Business Overview Page না রেখে একটি **Smart Business Control Center** হিসেবে তৈরি করা।

মাহি ম্যাডাম Dashboard খুলেই যেন বুঝতে পারেন আজকে ব্যবসায় কী হচ্ছে, কোন পণ্য বেশি বিক্রি হচ্ছে, কোন পণ্যের বিক্রি কমেছে, কতটি পার্সেল পাঠানো হয়েছে এবং কোথায় স্টকের সমস্যা রয়েছে।

পাশাপাশি Staff যেন Dashboard থেকেই প্রয়োজনীয় কাজগুলো দ্রুত সম্পন্ন করতে পারেন।

বর্তমান ERP-এর Design Theme, Sidebar, Database, Authentication এবং Business Logic বজায় রেখে এই Refactoring করা হবে।

## **০১. Current Dashboard — Problem Analysis**

আপনার দেওয়া Screenshot এবং Requirements অনুযায়ী:

| বর্তমান সমস্যা                            | প্রস্তাবিত সমাধান                        |
| ----------------------------------------- | ---------------------------------------- |
| Font অনেক ছোট                             | বড় ও সহজে পড়া যায় এমন Typography         |
| Quick Actions নিচে রয়েছে                  | Dashboard-এর একদম উপরে                   |
| গুরুত্বপূর্ণ Action সহজে পাওয়া যায় না     | Color-coded Quick Action Buttons         |
| Product Performance দেখা যাচ্ছে না        | Dedicated Product Performance Section    |
| Top Selling Products নেই                  | Date-wise Top Products                   |
| Slow-moving Products দেখা যায় না          | Slow-moving Inventory Analysis           |
| Negative Stock প্রতিরোধ প্রয়োজন           | Database-level Stock Protection          |
| Color Variant Analysis নেই                | Variant-wise Sales & Stock               |
| Parcel Summary নেই                        | Daily Courier & Parcel Overview          |
| Flash Sale Frontend রয়েছে                 | Existing Backend Integration সম্পন্ন করা |
| AI Automation প্রয়োজন                     | Mahi AI Studio Integration               |
| Expense Attachment দ্রুত যুক্ত করা যায় না | Quick Expense Entry with Attachment      |
| অনেক খালি জায়গা রয়েছে                     | Compact, Balanced Dashboard Layout       |

**মূল লক্ষ্য:** Dashboard খুলে ১০ সেকেন্ডের মধ্যে ব্যবসার গুরুত্বপূর্ণ অবস্থা বোঝা এবং প্রয়োজনীয় Action নেওয়া।

## **০২. Complete ERP Upgrade Ecosystem**

# **MAHI ERP V5.0**

Smart Business Control Center

Smart Dashboard

Quick Actions

Product Intelligence

Stock Protection

Flash Sale

Variant Analytics

Courier Tracking

Mahi AI Studio

Expense Control

**Existing Central Supabase Database**

ERP · E-commerce · AI · Inventory · Courier

সবগুলো Module বর্তমান Database-এর সঙ্গে সংযুক্ত থাকবে। কোনো আলাদা ERP, Product Database বা Duplicate Management System তৈরি করা হবে না।

# **Part A — Smart Dashboard Refactoring**

## **০৩. Final Desktop Dashboard Concept**

নতুন Dashboard-এর Layout নিচের মতো হবে। বর্তমান Dark Navy Sidebar, Pink Accent এবং Glamours Gallery-এর Branding বজায় থাকবে।

**Glamours Gallery by Mahi**

Smart Business Dashboard

&#x20;All Branches&#x20;

&#x20;15 Dec, 2026

### **Quick Actions**

**New Sale**

POS & Invoice

**Purchase Order**

New Purchase

**Add Expense**

With Attachment

**Add Product**

Product Entry

**Send Parcel**

Courier Booking

**Generate AI**

Product Images

### **Business Overview**

Today

Total Sales

# **৳85,420**

Collection

# **৳72,500**

Expenses

# **৳12,800**

Net Profit

# **৳24,650**

Orders

# **128**

Parcels Sent

# **96**

Low Stock

# **42**

Products Sold

# **214**

Returns

# **5**

Negative Stock

# **0**

### **Sales & Collection**

Last 7 Days

Sales

Collection

### **Top Selling Products**

View All

Premium Face Cream

**46 pcs**

Imported Lipstick

**38 pcs**

Luxury Three Piece

**31 pcs**

**Flash Sale**

# **12 Products**

Campaign Overview

**Courier Overview**

# **96 Parcels**

Dispatched Today

Mahi AI Studio

Powered by Code Bondhu IT

Proposed Dashboard Layout। এখানে দেখানো Sales, Product ও Parcel Data শুধুমাত্র UI Reference। Production-এ সব তথ্য বাস্তব ERP Database থেকে আসবে।

## **০৪. Dashboard Information Hierarchy**

Dashboard-এর Section Order হবে:

| Position | Section                     |
| -------- | --------------------------- |
| 01       | Branch Selector & Calendar  |
| 02       | Colorful Quick Actions      |
| 03       | Financial Overview          |
| 04       | Daily Operations Overview   |
| 05       | Business Alerts             |
| 06       | Sales & Collection Chart    |
| 07       | Top Selling Products        |
| 08       | Slow-moving Products        |
| 09       | Product Variant Performance |
| 10       | Courier & Parcel Overview   |
| 11       | Flash Sale Performance      |
| 12       | Recent Sales & Activities   |

প্রথম Screen-এই Quick Actions, Financial Overview এবং Daily Business Status দেখা যাবে। নিচের Analytics Section প্রয়োজন অনুযায়ী Scroll করে দেখা যাবে।

## **০৫. Typography & UI Accessibility Upgrade**

বর্তমান Screenshot-এ Font, Navigation Label এবং Secondary Text তুলনামূলক ছোট। এগুলো পুরো Dashboard-এ Refactor করতে হবে।

| UI Element            | Recommended Font Size |
| --------------------- | --------------------- |
| Main Page Heading     | 24–28px               |
| Section Heading       | 18–20px               |
| KPI Amount            | 26–32px               |
| KPI Label             | 14px                  |
| Sidebar Menu          | 14–15px               |
| Table Header          | 13–14px               |
| Table Data            | 14–15px               |
| Buttons               | 14–16px               |
| Secondary Information | 12–13px               |

Design Rules:

- গুরুত্বপূর্ণ Amount ও Quantity সহজে পড়া যাবে।
- টাকার বড় অঙ্ক Card থেকে বের হয়ে যাবে না।
- Light Gray Text-এর Contrast বাড়াতে হবে।
- Mobile Touch Target কমপক্ষে 44px রাখতে হবে।
- অপ্রয়োজনীয় Shadow, Border ও Gradient কমাতে হবে।
- বর্তমান Design System-এর Shared Components ব্যবহার করতে হবে।

# **Part B — Quick Action System**

## **০৬. Colorful Quick Actions V2.0**

Quick Actions Dashboard-এর একদম উপরে থাকবে। সবচেয়ে গুরুত্বপূর্ণ তিনটি Action প্রথমে দেখাবে।

**New Sale**

POS / Invoice

**Purchase Order**

Purchase Entry

**Add Expense**

Expense + Attachment

**Add Product**

Product Management

**Add Customer**

Customer Entry

**Send Parcel**

Courier Booking

**Stock Update**

Authorized Adjustment

**Flash Sale**

Campaign Management

**Mahi AI Studio**

AI Product Images

প্রতিটি Action বর্তমান ERP-এর সংশ্লিষ্ট Route-এ নিয়ে যাবে।

নতুন করে Sales Form, Purchase Form বা Expense Module তৈরি করার প্রয়োজন নেই।

### **Quick Action Settings**

Super Admin চাইলে নির্ধারণ করতে পারবেন কোন Role-এর জন্য কোন Quick Action দেখা যাবে, কোনগুলো প্রথমে থাকবে এবং কোনগুলো Hide করা হবে।

Header-এ বর্তমানে যে Quick Actions Button রয়েছে, সেটি এবং Dashboard Quick Actions একই Configuration ব্যবহার করবে।

## **০৭. Quick Expense with Attachment**

Expense Entry-কে বিশেষ গুরুত্ব দিতে হবে। কারণ দৈনন্দিন খরচের সঙ্গে Bill, Receipt ও Payment Proof সংরক্ষণ করা প্রয়োজন।

## **New Expense**

Quick Expense Entry

Date12/15/26

BranchHead Office

Expense CategoryTransport ExpenseExpense Amount (৳)

Payment Account

Cash

Bank

MFS

Bill / Receipt Attachment

**Upload Receipt**

Camera · Image · PDF

Note

&#x20;Save Expense

Interactive Form Concept — বাস্তব ERP-তে তথ্য বা Attachment সংরক্ষণ করছে না।

Backend Requirements:

- Existing Expense Category ব্যবহার।
- Existing Cash, Bank ও MFS Account ব্যবহার।
- Expense Voucher-এর সঙ্গে Attachment Link করা।
- JPG, PNG, PDF এবং Mobile Camera Support।
- Permission-based Attachment Preview।
- Expense Edit করলে সঠিক Audit History।
- Existing Accounts Ledger-এ সঠিক Posting।
- Duplicate Expense Posting প্রতিরোধ।

Attachment Upload-এর কারণে Expense দুইবার Post হওয়া যাবে না।

# **Part C — Product Intelligence & Analytics**

## **০৮. Product Performance 360**

মাহি ম্যাডামের জন্য সবচেয়ে গুরুত্বপূর্ণ নতুন Module হবে **Product Performance 360**।

এখানে প্রতিটি পণ্যের বিক্রি, লাভ, স্টক, কালার, রিটার্ন এবং বিক্রির গতি দেখা যাবে।

Top Selling

Slow Moving

High Profit

Dead Stock

Color Performance

Stock Movement

### **Product Performance Filters**

### **Product Performance Filters**

Today7 Days30 DaysCustom

BranchAll Branches

CategoryAll Categories

Rank Products By

QuantityRevenueProfit

Proposed Filter Behavior · বাস্তব Category ও Branch ERP থেকে আসবে।

Calendar-এর Date পরিবর্তন করলে Product Performance-এর সমস্ত Date-dependent তথ্য পরিবর্তন হবে।

Current Stock এবং Selected Period Closing Stock আলাদা Label দিয়ে দেখাতে হবে।

## **০৯. Top Selling Products**

আজকে, গত সাত দিনে অথবা নির্বাচিত সময়ের মধ্যে কোন পণ্য সবচেয়ে বেশি বিক্রি হয়েছে তা সরাসরি Dashboard-এ দেখা যাবে।

### **Top Selling Products**

Sample: Today

1

Premium Face Cream

৳43,000 Revenue

**86 pcs**

Sold

2

Imported Lipstick

৳22,400 Revenue

**64 pcs**

Sold

3

Luxury Three Piece

৳96,000 Revenue

**48 pcs**

Sold

4

Face Powder

৳18,500 Revenue

**37 pcs**

Sold

5

Ladies Perfume

৳29,000 Revenue

**29 pcs**

Sold

Illustrative Product Data

Top Products শুধু Quantity অনুযায়ী নয়, Sales Revenue ও Gross Profit অনুযায়ীও Ranking করা যাবে।

একটি পণ্যে Click করলে তার Product Details অথবা Product Performance Report খুলবে।

## **১০. Slow-moving & Dead Stock Intelligence**

যেসব পণ্য দীর্ঘদিন ধরে বিক্রি হচ্ছে না, সেগুলো আলাদাভাবে চিহ্নিত করা হবে।

### **Slow-moving Inventory**

No Sale · 30 Days

# **128**

No Sale · 60 Days

# **74**

No Sale · 90 Days

# **31**

| Product                | Stock | No Sale |
| ---------------------- | ----- | ------- |
| Old Fashion Collection | 45    | 95d     |
| Imported Face Powder   | 68    | 72d     |
| Ladies Accessories     | 112   | 45d     |
| Premium Skin Cream     | 34    | 32d     |

Illustrative data · Thresholds configurable

Slow-moving Product Report-এ থাকবে:

- Product Name ও SKU।
- Category ও Variant।
- Current Stock Quantity।
- Last Sale Date।
- Days Without Sale।
- Stock Cost Value।
- গত ৩০ দিনের Sales Quantity।
- Sales Growth বা Decline।
- Flash Sale Recommendation।

নতুন যোগ করা পণ্যকে সঙ্গে সঙ্গে Dead Stock হিসেবে চিহ্নিত করা যাবে না। Out-of-stock পণ্যকেও Slow-moving Stock হিসাব থেকে আলাদা রাখতে হবে।

## **১১. Product 360 — Individual Performance Profile**

প্রতিটি Product Details Page-এ একটি নতুন **Performance Tab** থাকবে।

Existing Product Details অক্ষত থাকবে। শুধু একটি Analytics Tab যুক্ত হবে।

## **Premium Face Cream**

SKU: MG-10245 · Skincare

Overview

Stock

Variants

Performance

AI Images

Current Stock

# **245 pcs**

Sold This Month

# **186 pcs**

Net Sales

# **৳93,000**

Gross Profit

# **৳32,550**

Return Quantity

# **8 pcs**

Sell-through Rate

# **43.2%**

**Monthly Sales Trend**

AI Product Insight

গত সময়ের তুলনায় বিক্রি বৃদ্ধি পেয়েছে। বর্তমান বিক্রির গতি ও Stock Coverage যাচাই করে পরবর্তী Purchase পরিকল্পনা করুন।

Sample Product Performance Profile

এখানে Product-wise Gross Profit, Return Rate, Purchase History, Average Daily Sales এবং Stock Movement Report যুক্ত করা হবে।

Gross Profit হিসাব অবশ্যই Existing Costing Method ও Actual Cost of Goods Sold অনুযায়ী হবে।

# **Part D — Product Color Variant Management**

## **১২. Smart Color Variant Performance**

Fashion, Lipstick, Cosmetics এবং অন্যান্য Color বা Shade-based Products-এর জন্য Variant Analytics অত্যন্ত গুরুত্বপূর্ণ।

একটি Product-এর কোন Color বেশি বিক্রি হচ্ছে, কোন Color-এর Stock শেষ হয়ে যাচ্ছে এবং কোন Color বিক্রি হচ্ছে না—সবকিছু আলাদাভাবে দেখা যাবে।

### **Color Variant Performance**

Premium Three Piece · Sample Monthly Data

Maroon

**86**

Sold

12

Stock

Black

**74**

Sold

28

Stock

Emerald Green

**52**

Sold

35

Stock

Pink

**21**

Sold

68

Stock

Navy Blue

**12**

Sold

94

Stock

&#x20;Most Popular: **Maroon**

&#x20;Slow Moving: **Navy Blue**

### **Variant-wise Business Actions**

| Variant Condition      | Suggested Action          |
| ---------------------- | ------------------------- |
| High Sales + Low Stock | Purchase Recommendation   |
| Low Sales + High Stock | Flash Sale Recommendation |
| Zero Stock             | Out of Stock              |
| Negative Stock         | Critical Inventory Alert  |
| Missing Image          | Generate AI Image         |
| High Return Rate       | Product Quality Review    |

Existing Variant ID-ই হবে সমস্ত Analytics, Inventory, Flash Sale এবং AI Image-এর মূল Reference।

# **Part E — Inventory Protection & Stock Intelligence**

## **১৩. Zero Negative Stock Architecture**

এটি পুরো ERP-এর সবচেয়ে গুরুত্বপূর্ণ Backend Requirement।

শুধু Frontend-এ Stock কম দেখিয়ে কিংবা Minus Stock Hide করে সমস্যার সমাধান করা যাবে না।

**Database ও Transaction Level-এ Negative Stock প্রতিরোধ করতে হবে।**

**Sales / POS / Online Order / Transfer**

**Validate Product + Variant + Branch**

**Check Available Stock**

**Atomic Stock Validation**

**Sufficient Stock**

Allow Transaction

Complete atomic stock posting

**Insufficient Stock**

Block Transaction

Show available quantity

### **Example**

### **Stock Protection Simulator**

Available Stock

Requested Sale Quantity

**Sale Blocked**

Insufficient stock. 2 more units required.

Available Quantity

**10 pcs**

### **Backend Protection Scope**

| Transaction               | Stock Validation                   |
| ------------------------- | ---------------------------------- |
| POS Sale                  | Mandatory                          |
| Online Order Confirmation | Reserve available stock            |
| Sales Invoice Editing     | Validate quantity difference       |
| Branch Transfer           | Validate source branch             |
| Purchase Return           | Mandatory                          |
| Damage Entry              | Mandatory                          |
| Stock Adjustment          | Permission and quantity validation |
| Flash Sale Order          | Mandatory                          |
| Concurrent Sales          | Atomic validation                  |

### **Database Implementation Rules**

- Existing Stock Ledger ও Stock Balance Source ব্যবহার করতে হবে।
- Product, Variant, Branch এবং Warehouse অনুযায়ী Stock যাচাই করতে হবে।
- Physical Stock, Reserved Stock এবং Available Stock আলাদা রাখতে হবে।
- একই Product একসঙ্গে দুইজন Staff বিক্রি করলে Race Condition প্রতিরোধ করতে হবে।
- PostgreSQL Transaction, Row Lock অথবা Atomic Conditional Update ব্যবহার করতে হবে।
- Online Order Cancel হলে Reservation সঠিকভাবে Release করতে হবে।
- Partial Return ও Cancelled Sale-এর Stock Reversal একবারই হবে।

```
-- Conceptual stock validation only.
-- Adapt to the existing inventory transaction service.

UPDATE stock_balance
SET quantity = quantity - requested_quantity
WHERE variant_id = target_variant
  AND branch_id = target_branch
  AND quantity >= requested_quantity
RETURNING quantity;
```

এটি শুধু Implementation Concept। Existing Schema Audit ছাড়া সরাসরি এই SQL চালানো যাবে না।

## **১৪. Existing Negative Stock Audit & Reconciliation**

আগের Migration এবং Historical Transaction-এর কারণে কোনো Negative Stock থাকলে প্রথমে সেটি Audit করতে হবে।

Negative Stock-কে সরাসরি Zero করে দেওয়া যাবে না। এতে Inventory Valuation, Sales History এবং Accounts-এর হিসাব পরিবর্তিত হতে পারে।

### **Critical Inventory Alerts**

Sample Audit Results

Premium Lipstick · Shade 03

Branch A

## **-5**

Luxury Three Piece · Maroon

Head Office

## **-2**

Imported Face Cream

Branch B

## **-8**

প্রতিটি Negative Stock-এর জন্য Original Transaction, Purchase, Sale, Transfer, Return এবং Opening Balance পরীক্ষা করতে হবে। প্রয়োজন হলে Authorized Reconciliation Voucher-এর মাধ্যমে সমাধান করা হবে।

# **Part F — Flash Sale Complete Backend Integration**

## **১৫. Flash Sale Engine V2.0**

Niha-এর Feedback অনুযায়ী E-commerce Homepage-এ Flash Sale যোগ করার ব্যবস্থা ইতোমধ্যে রয়েছে, কিন্তু Backend Integration অসম্পূর্ণ।

সুতরাং নতুন Flash Sale Homepage তৈরি না করে Existing Frontend Component-এর সঙ্গে একটি কার্যকর Campaign Management System সংযুক্ত করতে হবে।

# **FLASH SALE**

Limited Time · Special Offers

Luxury Cream

~~৳1,200~~

# **৳899**

76% of campaign quota sold

Imported Lipstick

~~৳850~~

# **৳599**

48% of campaign quota sold

Existing Homepage Flash Sale Section-এর প্রস্তাবিত Dynamic Behavior

## **১৬. Flash Sale Campaign Management**

Admin ERP থেকে Campaign তৈরি করতে পারবেন।

### **Create Flash Sale Campaign**

Campaign Name

Start Date12/18/26

End Date12/20/26

Discount Type

PercentageFixed Amount

Regular Price (৳)

Discount (%)

Campaign Quantity Limit

Flash Sale Price

# **৳900**

Customer Saves

# **৳300**

Campaign Configuration Prototype। বাস্তব Campaign তৈরি বা Publish করা হচ্ছে না।

Campaign Features:

- Product Selection।
- Variant-wise Discount।
- Percentage অথবা Fixed Price Discount।
- Campaign Start ও End Date-Time।
- Maximum Campaign Quantity।
- Customer-wise Purchase Limit।
- Campaign Banner।
- Enable / Disable।
- Existing Homepage Synchronization।
- Sales ও Revenue Report।

## **১৭. Flash Sale Automation Logic**

**Admin Creates Campaign**

Product · Variant · Price · Duration

**Scheduled Campaign**

Waiting for start time

**Campaign Active**

Homepage displays valid products

**Customer Places Order**

Backend validates price, quota and stock

**Campaign Ends**

Expiry or allocated quantity exhausted

**Regular Pricing Restored**

Original product price remains unchanged

Flash Sale শুরু ও শেষ হওয়ার জন্য Product Master-এর Regular Price পরিবর্তন করা যাবে না।

Order Processing-এর সময় Backend যাচাই করবে Campaign Active কি না, Stock আছে কি না, Campaign Quantity Limit অতিক্রম করছে কি না এবং Customer সঠিক Discount পাচ্ছেন কি না।

Campaign-এর Timezone হবে `Asia/Dhaka`। Homepage Countdown শুধু UI-তে নয়, Server-side Pricing-এর সঙ্গেও সামঞ্জস্যপূর্ণ হতে হবে।

# **Part G — Courier & Parcel Intelligence**

## **১৮. Today's Parcel Overview**

মাহি ম্যাডাম Dashboard থেকেই দেখতে পারবেন আজ কতটি Parcel Courier-এ পাঠানো হয়েছে এবং কতগুলো এখনো Pending রয়েছে।

### **Courier Overview**

Today

New Orders

# **128**

Ready to Pack

# **18**

Packed

# **110**

Dispatched

# **96**

Delivered

# **82**

Returned

# **7**

COD Receivable

# **৳1,84,500**

Courier Charges

# **৳8,640**

Illustrative metrics. প্রতিটি Status-এর হিসাব সংশ্লিষ্ট দিনের event timestamp অনুযায়ী হবে।

## **১৯. Complete Parcel Lifecycle**

**Order Confirmed**

**Ready to Pack**

**Packed**

**Courier Booked**

**Dispatched**

**Delivered**

**COD Settlement**

Courier Booking এবং Dispatched এক বিষয় নয়। আজ কতটি Parcel গেছে জানতে Actual Dispatch বা Verified Courier Handover Status-এর হিসাব নিতে হবে।

Courier Status-এর সঙ্গে Existing Order, Invoice, Customer, Tracking ID এবং COD Settlement যুক্ত থাকবে।

Returned Parcel-এর ক্ষেত্রে Stock পুনরায় গ্রহণের আগে Actual Product Return ও Condition যাচাই করতে হবে।

### **Courier Performance Report**

| Metric                | Purpose               |
| --------------------- | --------------------- |
| Parcels Sent          | দৈনিক Dispatch        |
| Pending Delivery      | এখনো পৌঁছায়নি         |
| Delivery Success Rate | Courier Performance   |
| Returned Parcels      | ব্যর্থ ডেলিভারি       |
| COD Pending           | Courier-এর কাছে পাওনা |
| COD Received          | প্রাপ্ত টাকা          |
| Courier Expense       | মোট খরচ               |
| Average Delivery Time | Delivery Efficiency   |

যে Courier Integration ইতোমধ্যে রয়েছে সেটিই Reuse করতে হবে। নতুন করে Integration করার আগে Current Courier API ও Webhook Flow Audit করতে হবে।

# **Part H — AI Data Automation**

## **২০. Mahi AI Studio — Native ERP Integration**

আগের Mahi AI Studio পরিকল্পনা এই Dashboard Upgrade-এর অংশ হিসেবে থাকবে।

AI-এর কাজ দুটি ভাগে বিভক্ত করা হবে।

**AI Product Studio**

Fashion Model, Cosmetics Photography, Product Images ও Variant Images তৈরি।

**AI Business Intelligence**

Sales, Profit, Stock, Product Performance ও Business Recommendations ব্যাখ্যা করা।

AI Studio-এর জন্য Dedicated Routes থাকবে। ERP-এর ডান পাশে Floating AI Icon থেকে Authorized User ও Admin সেখানে যেতে পারবেন। বিদ্যমান `/ai/login` ও `/ai/dashboard` Architecture ব্যবহার করতে হবে।

## **২১. AI Automatic Product Data Entry**

নতুন Product Add করার সময় শুধু ছবি Generate নয়, Image থেকে পণ্যের তথ্য শনাক্ত করার সুবিধাও ধাপে ধাপে যুক্ত করা উচিত।

### **AI Smart Product Entry**

**Upload Product Photo**

Package · Label · Catalogue

AI Extracted Product Information

Product Name

Premium Moisturizing Cream

Brand

Detected from label

Category

Skincare / Cream

Size

50g

Variant

Original

Description

AI Suggested Draft

Purchase Price, Selling Price, Stock Quantity এবং SKU-এর জন্য Existing Verified Data বা User Input প্রয়োজন।

Review & Apply Product Data

AI Data Extraction UI Concept

AI ছবির Label থেকে Product Name, Brand, Size, Shade ও অন্যান্য দৃশ্যমান তথ্য বের করার চেষ্টা করবে। Category Suggestion, Product Description, SEO Title এবং Alt Text তৈরি করতে পারবে।

তবে AI কোনোভাবেই নিজে থেকে Purchase Price, Selling Price, Stock Quantity, Barcode বা Product Claims অনুমান করে Final Save করতে পারবে না।

User Review-এর পর Existing Product Form-এ তথ্য Apply হবে।

## **২২. AI Daily Business Brief**

Dashboard-এর মধ্যে একটি ছোট AI Business Insight Section থাকবে।

### **Mahi AI — Daily Business Brief**

15 December 2026 · Example

আজকের ব্যবসার গুরুত্বপূর্ণ তথ্য:

**Sales Performance**

আগের সমপরিমাণ সময়ের তুলনায় আজকের বিক্রি ১৮% বেশি। Skincare Category সবচেয়ে ভালো করছে।

**Stock Alert**

১২টি জনপ্রিয় Product-এর Stock কমে এসেছে। Purchase পরিকল্পনা করা প্রয়োজন।

**Flash Sale Opportunity**

১৮টি Product দীর্ঘদিন বিক্রি হচ্ছে না। Stock Cost ও Profit Margin যাচাই করে Flash Sale চালু করা যেতে পারে।

**Courier Update**

আজ ৯৬টি Parcel Dispatched হয়েছে। ১৪টি Packed Order এখনো Dispatch হয়নি।

Sample AI Brief · বাস্তব ERP Data বিশ্লেষণ করা হয়নি।

এখানে AI নিজে হিসাব করবে না। PostgreSQL RPC-এর মাধ্যমে Verified Business Metrics সংগ্রহ করে Gemini সেই তথ্য সহজ ভাষায় ব্যাখ্যা করবে।

এতে ভুল Sales Amount, Profit কিংবা Stock Quantity তৈরি হওয়ার ঝুঁকি কমবে।

## **২৩. AI Flash Sale Recommendation**

AI Product Performance থেকে Campaign Candidate সাজেস্ট করতে পারবে।

### **Flash Sale Profit Simulator**

Minimum Days Without Sale

**60 Days**

Product Cost (৳)

Regular Price (৳)

Other Variable Cost per Unit (৳)

Flash Sale Discount

**25%**

Campaign Price

# **৳900**

Contribution per Unit

# **৳200**

এই হিসাব অনুযায়ী Discount দেওয়ার পরও Positive Contribution রয়েছে।Illustrative calculator. Actual tax, fees এবং অন্যান্য খরচ Existing ERP থেকে যাচাই করতে হবে।

AI Campaign Suggestion তৈরি করতে পারবে। কিন্তু Admin Approval ছাড়া Flash Sale Activate কিংবা Product Price Change করতে পারবে না।

# **Part I — Backend, Data Integrity & Performance**

## **২৪. Centralized Business Metrics Engine**

বর্তমান Dashboard, Product Performance, Reports এবং AI-এর জন্য আলাদা আলাদা Calculation Logic তৈরি করা যাবে না।

**Dashboard**

**Reports**

**AI Assistant**

### **Business Metrics Engine**

Centralized Supabase RPC Services

Sales

Stock

Purchase

Accounts

Courier

Products

### **Proposed Backend Services**

| Proposed RPC                 | Purpose                           |
| ---------------------------- | --------------------------------- |
| `get_dashboard_overview`     | Financial and operational summary |
| `get_dashboard_quick_stats`  | Orders, sales quantity ও parcels  |
| `get_product_performance`    | Product-wise performance          |
| `get_top_selling_products`   | Top Products Ranking              |
| `get_slow_moving_products`   | Slow-moving ও Dead Stock          |
| `get_variant_performance`    | Color ও Variant Analytics         |
| `get_stock_alerts`           | Low, zero ও negative stock        |
| `get_courier_overview`       | Parcel ও COD Summary              |
| `get_flash_sale_performance` | Campaign Analytics                |
| `get_ai_business_context`    | Verified AI Business Metrics      |

এগুলো Proposed Function Name। Existing Database-এ একই ধরনের RPC থাকলে নতুন RPC তৈরি না করে Existing Function Extend বা Reuse করতে হবে।

## **২৫. Calculation Rules — Single Source of Truth**

| Metric            | Calculation Basis                                                         |
| ----------------- | ------------------------------------------------------------------------- |
| Net Sales         | Posted Sales minus applicable Sales Returns                               |
| Collection        | Actual received payments                                                  |
| Gross Profit      | Net Sales minus Net COGS                                                  |
| Net Profit        | Existing accounting policy অনুযায়ী Income minus Expenses                  |
| Product Sold      | Posted sold quantity minus returned quantity                              |
| Available Stock   | Physical sellable stock minus active reservations                         |
| Slow-moving Stock | Configured period without qualifying sales                                |
| Parcel Sent Today | Actual dispatch timestamp                                                 |
| COD Pending       | Collectible COD minus settled amounts, adjusted for cancellations/returns |
| Customer Due      | Verified receivable ledger balance                                        |
| Supplier Due      | Verified payable ledger balance                                           |

Dashboard, Reports এবং AI Business Brief-এ একই Date Range, Branch ও Status Filter ব্যবহার করলে একই Metric-এর Result মিলতে হবে।

বর্তমান Screenshot-এ Customer Due প্রায় **৳19.58 কোটি** এবং Supplier Due প্রায় **৳43.84 লাখ** দেখা যাচ্ছে। এগুলো সত্যিকার Ledger Balance কি না, তা Screenshot থেকে নিশ্চিত হওয়া সম্ভব নয়। বিশেষ করে পূর্ববর্তী Data Migration-এর কারণে Receivable ও Payable Reconciliation-কে Dashboard UAT-এর অংশ করতে হবে।&#x20;

## **২৬. Global Calendar & Branch Filter**

সম্পূর্ণ Dashboard-এ একটি Centralized Filter State থাকবে।

### **Global Dashboard Filters**

BranchAll BranchesDate Range

TodayYesterday7 Days30 DaysCustom

Affected Sections

Sales & Collection

Expenses & Profit

Product Performance

Variant Sales

Courier Activity

Flash Sale Performance

বর্তমান Customer Due, Supplier Due ও Physical Stock হলো Balance-based Metric। এগুলোতে Date Range-এর লেনদেনের মোট হিসাব এবং Current Balance গুলিয়ে ফেলা যাবে না।

Historical Balance প্রয়োজন হলে নির্বাচিত তারিখ পর্যন্ত Ledger থেকে As-of Balance বের করতে হবে।

## **২৭. Real-time Dashboard & Page Speed**

AI ও Analytics যুক্ত হওয়ার কারণে বর্তমান ERP Slow হয়ে যাওয়া যাবে না।

### **Loading Strategy**

**Priority 01 — Instant UI**

Header, Sidebar, Quick Actions ও Dashboard Structure প্রথমে Render হবে।

**Priority 02 — Core Business KPIs**

Optimized aggregated RPC থেকে Sales, Collection, Expense ও Profit আসবে।

**Priority 03 — Product Analytics**

Top Products, Slow-moving Products ও Variant Performance প্রয়োজন অনুযায়ী Load হবে।

**Priority 04 — AI Insights**

Background-এ Verified Metrics থেকে AI Brief তৈরি হবে। Dashboard-এর Rendering Block করবে না।

Technical Requirements:

- Server-side Aggregation।
- Existing TanStack Query Cache Reuse।
- Parallel Independent Queries।
- Lazy Loading of Heavy Analytics।
- Cursor-based বা Server-side Pagination।
- No Full Table Download।
- No N+1 Query।
- Appropriate Composite Indexes।
- Branch-wise Query Cache Isolation।
- Transaction-driven Cache Invalidation।
- Lazy-loaded AI Routes।
- No repeated Gemini Request on every Dashboard Render।

Dashboard-এ কোনো Request Fail করলে Zero Amount দেখিয়ে বিভ্রান্ত করা যাবে না। Loading, Empty Data এবং Failed Request—তিনটি আলাদা State দেখাতে হবে।

# **Part J — Routes & Permission Architecture**

## **২৮. Complete Route Integration Plan**

নিচের Route-গুলো Suggested Architecture। Existing Route Audit করে একই Route থাকলে সেটিই ব্যবহার করতে হবে।

| Route                          | Purpose                                    |
| ------------------------------ | ------------------------------------------ |
| `/dashboard`                   | Refactored Business Dashboard              |
| `/products/performance`        | Product Performance 360                    |
| `/products/:id`                | Existing Product Details + Performance Tab |
| `/inventory/alerts`            | Inventory Alerts                           |
| `/inventory/reconciliation`    | Authorized Stock Reconciliation            |
| `/marketing/flash-sales`       | Flash Sale Management                      |
| `/marketing/flash-sales/:id`   | Campaign Details & Performance             |
| `/courier`                     | Existing Courier Management                |
| `/reports/courier-performance` | Courier Performance Report                 |
| `/ai/login`                    | AI Authentication                          |
| `/ai/dashboard`                | AI Control Center                          |
| `/ai/studio`                   | Product Image Generation                   |
| `/ai/library`                  | AI Image Library                           |
| `/ai/training`                 | Prompt Configuration                       |
| `/ai/settings`                 | AI Settings                                |

Existing Sidebar-এ নতুন করে অনেক Main Menu যোগ করার প্রয়োজন নেই।

Product Performance থাকবে Products & Inventory-এর অধীনে। Flash Sale থাকবে Existing Marketing বা E-commerce Management Section-এ। Courier Report থাকবে Courier Module-এ। AI Studio খোলা যাবে Floating AI Icon থেকে।

## **২৯. Role-wise Access**

| Feature                 | Super Admin | Manager    | Authorized Staff |
| ----------------------- | ----------- | ---------- | ---------------- |
| All Branch Dashboard    | ✓           | Assigned   | Assigned         |
| New Sale                | ✓           | ✓          | Permission       |
| Purchase Order          | ✓           | ✓          | Permission       |
| Expense Entry           | ✓           | ✓          | Permission       |
| Product Performance     | ✓           | ✓          | Permission       |
| Profit & Cost Reports   | ✓           | Permission | Permission       |
| Stock Reconciliation    | ✓           | Permission | —                |
| Flash Sale Create       | ✓           | Permission | —                |
| Flash Sale Publish      | ✓           | Permission | —                |
| Courier Operations      | ✓           | ✓          | Permission       |
| AI Image Generate       | ✓           | ✓          | Permission       |
| AI Prompt Configuration | ✓           | Permission | —                |
| AI API Settings         | ✓           | —          | —                |

সব Permission বর্তমান ERP Role Management-এর সঙ্গে যুক্ত হবে। Frontend-এ Button Hide করার পাশাপাশি Backend ও RLS Policy-তেও Permission Validation থাকবে।

# **Part K — Implementation Roadmap**

## **৩০. Complete Development Execution Plan**

1. **Phase 01 — Legacy System & Data Audit**

   Existing Dashboard, Sales, Purchase, Expenses, Product Variants, Inventory, Courier, Flash Sale Frontend এবং Database RPC Audit।

   বিশেষভাবে Existing Negative Stock ও Ledger Balance যাচাই।
2. **Phase 02 — Inventory Protection**

   Negative Stock Prevention, Concurrent Transaction Protection, Reservation ও Stock Reversal Logic।

   Critical backend priority
3. **Phase 03 — Dashboard UI V5.0**

   Font Size, Quick Actions, Global Calendar, KPI Cards, Mobile Responsive Layout ও User-friendly Navigation।
4. **Phase 04 — Product Performance 360**

   Top Products, Slow-moving Products, Product Profile, Color Variant Analytics ও Stock Movement Intelligence।
5. **Phase 05 — Courier & Expense Enhancement**

   Daily Parcel Tracking, COD Summary, Courier Reports এবং Expense Attachment Integration।
6. **Phase 06 — Flash Sale Backend**

   Existing Homepage Integration, Campaign Management, Scheduled Activation, Discount Validation এবং Inventory-safe Checkout।
7. **Phase 07 — Mahi AI Integration**

   Gemini API, AI Product Image Generation, AI Data Extraction, Floating AI Launcher এবং AI Business Brief।
8. **Phase 08 — Performance & Security**

   RPC Optimization, Query Caching, Database Indexing, RLS, Permission এবং Data Reconciliation।
9. **Phase 09 — Final UAT & Production Release**

   Real Transaction Testing, Cross-branch Testing, E-commerce Testing, Mobile Testing এবং Regression Audit।

## **৩১. Development Priority Matrix**

| Priority | Module                             | Importance  |
| -------- | ---------------------------------- | ----------- |
| P0       | Negative Stock Protection          | Critical    |
| P0       | Data & Ledger Reconciliation       | Critical    |
| P0       | Branch-wise Transaction Validation | Critical    |
| P1       | Dashboard Refactoring              | High        |
| P1       | Quick Actions                      | High        |
| P1       | Product Performance                | High        |
| P1       | Daily Parcel Overview              | High        |
| P1       | Flash Sale Backend Integration     | High        |
| P1       | Expense Attachment                 | High        |
| P2       | Variant Analytics                  | Enhancement |
| P2       | AI Product Studio                  | Enhancement |
| P2       | AI Product Data Extraction         | Enhancement |
| P2       | AI Business Recommendations        | Enhancement |

Stock এবং Accounts-এর হিসাব নিশ্চিত করার আগে AI Business Recommendations চালু করা উচিত নয়।

## **৩২. Final UAT Checklist**

### **ERP V5.0 — Master UAT Tracker**

0/30

0% Verified

**Dashboard & UI**

Quick Actions appear at the top

Font sizes are readable on desktop and mobile

All quick actions open existing routes

Calendar and branch filters work correctly

**Product Performance**

Top selling product data matches sales reports

Slow-moving products are identified correctly

Color and shade variants have independent analytics

Product-wise gross profit matches costing data

**Inventory**

Negative stock transactions are blocked

Concurrent sales cannot oversell stock

Existing negative balances are audited

Returns and transfers update stock correctly

**Flash Sale**

Existing homepage receives live campaign data

Campaign pricing is validated server-side

Expired campaigns stop automatically

Campaign quantity and available stock are enforced

**Courier & Expenses**

Today's dispatched parcels are counted correctly

COD settlement matches courier records

Expense attachment is saved securely

Expense posting does not duplicate ledger entries

**AI & Security**

Floating AI launcher works for authorized users

Product and variant AI images generate successfully

AI extracted information requires review

AI business data matches verified ERP metrics

API key remains server-side

Branch and role permissions are enforced

**Final Verification**

Existing ERP modules pass regression testing

E-commerce checkout works correctly

Dashboard queries are optimized

TypeScript and production build pass

&#x20;Copy UAT Report

# **৩৩. Final Product Vision**

GLAMOURS GALLERY BY MAHI

# **SMART ERP V5.0**

AI Powered Business Management

Smart Dashboard

Sales & Purchase

Smart Inventory

Product Analytics

Color Variants

Flash Sale

Courier 360

Accounts & Expense

Mahi AI Studio

**One Business · One ERP · One Database**

Secure · Intelligent · Automated

Powered by Code Bondhu IT

## **চূড়ান্ত Development Policy**

পুরো কাজটি আমাদের Legacy Process অনুসরণ করে করতে হবে।

**Audit First → Fix Existing → Reuse Components → Extend Backend → Refactor UI → Integrate AI → Test → Deploy**

কোনো Duplicate Table, Duplicate Route, Duplicate Product Module কিংবা Duplicate Calculation Engine তৈরি করা যাবে না।

বর্তমান Screenshot ও Niha-এর Requirements-এর ভিত্তিতে এই Master Plan তৈরি করেছি। Actual Repository, Flash Sale Backend, Courier API এবং Stock Transaction Logic এখনো সরাসরি Audit করা হয়নি। প্রস্তাবিত Route, RPC ও UI Structure তাই Existing Architecture যাচাই করে চূড়ান্ত করতে হবে।

এই Upgrade-এর পর মাহি ম্যাডামের জন্য ERP হবে শুধু হিসাব রাখার Software নয়—বরং প্রতিদিনের ব্যবসা পরিচালনা, পণ্যের বিক্রি বিশ্লেষণ, স্টক নিয়ন্ত্রণ, Flash Sale, Courier Management এবং AI Automation-এর একটি পূর্ণাঙ্গ **Business Decision-Making Platform**।
