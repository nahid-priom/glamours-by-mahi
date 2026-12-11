# Idempotency proof

Controlled second run (same source snapshot):

1. `node scripts/seed_amar_recovered_sales.mjs` → inserted 0 / idempotent 7,223  
2. `node scripts/seed_amar_returns.mjs` → inserted 0 / idempotent 7,286  
3. `node scripts/seed_amar_purchases.mjs` → inserted 0 / idempotent 2,339  

Before/after target counts: **all deltas = 0** (products, variants, customers, suppliers, sales, sale_items, sale_returns, purchases, images, FT).

Machine-readable copy: `migration/amar-solution/private-reports/idempotency-validation.json`.
