# Required client exports (still needed)

AmarSolution **remote API** recovery is in progress for several domains. This list is **only what still blocks full parity** — not items already recovered elsewhere.

## Already recovered (do **not** re-request as primary path)

| Domain | Recovery path | Status |
| --- | --- | --- |
| Product / variant masters | API + imports | Done (3,578 variants; extra non-Amar rows documented) |
| Sales headers | `sales-*.jsonl.gz` + recovery | 22,907 / 22,907 |
| Sale return headers | `purchase-returns` / returns export | 7,286 / 7,286 |
| Purchase headers | `/purchase` JSON export | 2,394 / 2,394 |
| Opening stock qty | `products-all` → Mode B opening post | **OPERATIONAL_READY** (0 diff all 5 branches) |
| Party opening AR/AP | Master `current_due` + dated party ledger rebuild | PASS (sums verified) |
| Product images | Non-nopic URLs | Partial (1,540 covers); remainder lacks source URL |
| Purchase line items | **API detail scrape in progress** | Checkpoint ~1,230 / 2,394 purchases fetched (HQ 942); see `purchase-items-export-checkpoint.json` |
| Sale return line SKUs | **HTML detail scrape in progress** | Checkpoint ~1,350 returns parsed; see `return-items-export-checkpoint.json` |

## Still needed from client (blocking)

### 1. Historical cashbook / bankbook / journal (critical)

| Need | Why | Amar probe |
| --- | --- | --- |
| Full **cash book** transaction export (all branches, all dates) | `financial_transactions` = **0**; Cash Book / P&amp;L / bank recon reports cannot show Amar history | `/account/*` endpoints **404** |
| **Bank book** / transfer / deposit / withdraw lines | Bank reconciliation and true cash position over time | Not available via API |
| **Expense** and non-purchase OpEx vouchers | P&amp;L expense side incomplete without inventing | Not available via API |

**Acceptable formats:** CSV/Excel export from Amar desktop, SQL dump, or authenticated HTML dump with date, account, amount, party, reference, branch.

**Not acceptable:** Screenshots only, or reconstructed totals without line-level entries.

### 2. Purchase lines (if API scrape cannot complete)

If authenticated purchase **HTML detail** pages remain rate-limited or blocked:

- Per-purchase **line export** (SKU/barcode, qty, unit cost, line total) for all **2,394** invoices, or
- Database export of `purchase_products` (or equivalent) joined to purchase id.

API recovery is ongoing; client export is fallback only if scrape stalls.

### 3. Sale return lines (if HTML scrape cannot complete)

Return **actual SKU lines** (not proportional allocation) for all **7,286** returns if HTML detail export cannot finish.

### 4. Optional / lower priority

| Item | Notes |
| --- | --- |
| Remaining **product images** | Only where Amar CDN has non-`nopic` URL |
| **Purchase return** line detail | 1 header exported; posting still Mode B |
| Standalone **customer collection** / **supplier payment** history beyond 1-row samples | Would supplement FT=cashbook once cashbook exists |

## Explicitly **not** requested

- Re-export of sales headers, purchase headers, or stock totals (already validated).
- Invented financial transactions to “match” due balances.
- Deletion of coexisting non-Amar catalog rows (3,578 vs 3,303) without business sign-off.