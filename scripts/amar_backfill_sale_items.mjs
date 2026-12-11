/**
 * Legacy zero-item-only backfill (barcode match). Prefer:
 *   node scripts/amar_reconcile_sale_items.mjs --dry-run|--execute
 * for partial sales, product-id matching, and idempotent migration_id_map line keys.
 * Mode B: inserts lines only; no stock posting.
 */
import fs from 'node:fs'
import zlib from 'node:zlib'
import { Client } from 'pg'

const root = new URL('../', import.meta.url).pathname
const env = Object.fromEntries(
  fs
    .readFileSync(`${root}.env.local`, 'utf8')
    .split('\n')
    .filter((x) => x && !x.startsWith('#') && x.includes('='))
    .map((x) => {
      const i = x.indexOf('=')
      return [x.slice(0, i), x.slice(i + 1).replace(/^"|"$/g, '')]
    }),
)
const org = env.MIGRATION_ORG_ID || 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
const source = `${root}migration/amar-solution/`
const money = (v) => Math.max(0, Number.parseFloat(v || 0) || 0)

function readGz(file) {
  const path = `${source}${file}`
  if (!fs.existsSync(path)) return []
  const text = zlib.gunzipSync(fs.readFileSync(path)).toString('utf8').trim()
  if (!text) return []
  return text.split('\n').filter(Boolean).map((l) => JSON.parse(l))
}

function extractLines(row) {
  const lines = []
  for (const it of row.saleProducts || []) {
    const barcode = String(it.barcode?.barcode || it.barcode || it.product?.barcode || '').trim()
    const qty = Math.max(0.001, Number(it.qty) || 1)
    const unit = money(it.product?.selling_price || it.selling_price || it.price || 0)
    const lineTotal = money(it.total || it.line_total || unit * qty)
    lines.push({ barcode, qty, unit, lineTotal, productId: it.product_id || it.product?.id })
  }
  const cart = row.cart
  if (Array.isArray(cart)) {
    for (const it of cart) {
      const barcode = String(it.barcode || it.product_barcode || it.barcode_id || '').trim()
      const qty = Math.max(0.001, Number(it.qty || it.quantity) || 1)
      const unit = money(it.selling_price || it.price || it.unit_price || 0)
      const lineTotal = money(it.total || it.line_total || unit * qty)
      lines.push({ barcode, qty, unit, lineTotal, productId: it.product_id })
    }
  }
  return lines
}

const sourceBySaleId = new Map()
for (const bid of ['942', '969', '1150', '1530', '1893']) {
  for (const row of readGz(`sales-${bid}.jsonl.gz`)) {
    sourceBySaleId.set(String(row.id), row)
  }
}
for (const row of readGz('recovered-sales-from-returns.jsonl.gz')) {
  if (!sourceBySaleId.has(String(row.id))) sourceBySaleId.set(String(row.id), row)
}

const c = new Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
await c.connect()
const stats = { scanned: 0, already_ok: 0, inserted_lines: 0, unmatched_barcode: 0, no_source: 0, sales_fixed: 0 }

try {
  const variants = new Map(
    (
      await c.query(
        `select id, barcode, purchase_price from public.product_variants
         where organization_id=$1 and deleted_at is null and barcode is not null`,
        [org],
      )
    ).rows.map((r) => [String(r.barcode), r]),
  )

  const sales = (
    await c.query(
      `select s.id, s.client_txn_key,
              (select count(*)::int from public.sale_items si where si.sale_id=s.id and si.deleted_at is null) as item_count
       from public.sales s
       where s.organization_id=$1 and s.deleted_at is null and s.client_txn_key like 'AMAR-S-%'`,
      [org],
    )
  ).rows

  for (const sale of sales) {
    stats.scanned += 1
    const amarId = String(sale.client_txn_key).replace(/^AMAR-S-/, '')
    const src = sourceBySaleId.get(amarId)
    if (!src) {
      stats.no_source += 1
      continue
    }
    const lines = extractLines(src)
    if (sale.item_count >= lines.length && sale.item_count > 0) {
      stats.already_ok += 1
      continue
    }
    if (!lines.length) {
      stats.already_ok += 1
      continue
    }

    // If sale already has some items, only add when zero (avoid duplicates without line identity)
    if (sale.item_count > 0) {
      stats.already_ok += 1
      continue
    }

    let added = 0
    for (const line of lines) {
      const v = line.barcode ? variants.get(line.barcode) : null
      if (!v) {
        stats.unmatched_barcode += 1
        continue
      }
      await c.query(
        `insert into public.sale_items (
           organization_id, sale_id, variant_id, qty, unit_price, line_discount, line_total, cost_price
         ) values ($1,$2,$3,$4,$5,0,$6,$7)`,
        [org, sale.id, v.id, line.qty, line.unit || 0, line.lineTotal || 0, money(v.purchase_price)],
      )
      added += 1
      stats.inserted_lines += 1
    }
    if (added > 0) stats.sales_fixed += 1
  }

  fs.mkdirSync(`${source}reports`, { recursive: true })
  fs.writeFileSync(`${source}reports/sale-items-backfill.json`, JSON.stringify(stats, null, 2))
  console.log(JSON.stringify(stats))
} finally {
  await c.end()
}
