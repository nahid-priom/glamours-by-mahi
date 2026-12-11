/**
 * Exact sale-item reconciliation:
 * 1) Create missing historical products/variants from verified source sale line identities
 * 2) Insert missing sale_items for short invoices (Mode B, no stock posting)
 * Idempotent via migration_id_map entity_type=sale_item_line source_record_id=AMAR-SIL-{sourceSaleProductId|hash}
 */
import crypto from 'node:crypto'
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
const staging = `${root}migration/amar-solution/`
const dryRun = process.argv.includes('--dry-run')
const money = (v) => Math.max(0, Number.parseFloat(v || 0) || 0)

function readGz(file) {
  const path = `${staging}${file}`
  if (!fs.existsSync(path)) return []
  const text = zlib.gunzipSync(fs.readFileSync(path)).toString('utf8').trim()
  if (!text) return []
  return text.split('\n').filter(Boolean).map((l) => JSON.parse(l))
}

function extractLines(row) {
  const lines = []
  for (const it of row.saleProducts || []) {
    const barcode = String(it.barcode?.barcode || it.barcode || it.product?.barcode || '').trim()
    const productId = it.product_id || it.product?.id
    const name = it.product?.product_name || it.product?.name || it.name || `Amar product ${productId || barcode}`
    const qty = Math.max(0.001, Number(it.qty) || 1)
    const unit = money(it.product?.selling_price || it.selling_price || it.price || it.unit_price || 0)
    const lineTotal = money(it.total || it.line_total || (unit > 0 ? unit * qty : 0))
    const sourceLineId = it.id != null ? String(it.id) : null
    lines.push({ barcode, productId, name, qty, unit, lineTotal, sourceLineId, origin: 'saleProducts' })
  }
  if (Array.isArray(row.cart)) {
    for (const [idx, it] of row.cart.entries()) {
      const barcode = String(it.barcode || it.product_barcode || it.barcode_id || '').trim()
      const productId = it.product_id
      const name = it.product_name || it.name || `Amar cart ${productId || barcode || idx}`
      const qty = Math.max(0.001, Number(it.qty || it.quantity) || 1)
      const unit = money(it.selling_price || it.price || it.unit_price || 0)
      const lineTotal = money(it.total || it.line_total || (unit > 0 ? unit * qty : 0))
      lines.push({
        barcode,
        productId,
        name,
        qty,
        unit,
        lineTotal,
        sourceLineId: it.id != null ? String(it.id) : `cart-${row.id}-${idx}`,
        origin: 'cart',
      })
    }
  }
  return lines
}

const sourceBySaleId = new Map()
for (const bid of ['942', '969', '1150', '1530', '1893']) {
  for (const row of readGz(`sales-${bid}.jsonl.gz`)) sourceBySaleId.set(String(row.id), row)
}
for (const row of readGz('recovered-sales-from-returns.jsonl.gz')) {
  if (!sourceBySaleId.has(String(row.id))) sourceBySaleId.set(String(row.id), row)
}

const c = new Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
await c.connect()
const stats = {
  dry_run: dryRun,
  sales_scanned: 0,
  already_complete: 0,
  products_created: 0,
  variants_created: 0,
  lines_inserted: 0,
  lines_idempotent: 0,
  unresolved_lines: 0,
  sales_repaired: 0,
  errors: 0,
}

try {
  const sales = (
    await c.query(
      `select s.id, s.client_txn_key, s.branch_id
       from public.sales s
       where s.organization_id=$1 and s.deleted_at is null and s.client_txn_key like 'AMAR-S-%'`,
      [org],
    )
  ).rows

  const existingItems = await c.query(
    `select si.sale_id, si.variant_id, si.qty, si.unit_price, pv.barcode
     from public.sale_items si
     join public.sales s on s.id=si.sale_id
     join public.product_variants pv on pv.id=si.variant_id
     where si.organization_id=$1 and si.deleted_at is null and s.client_txn_key like 'AMAR-S-%'`,
    [org],
  )
  const itemsBySale = new Map()
  for (const row of existingItems.rows) {
    if (!itemsBySale.has(row.sale_id)) itemsBySale.set(row.sale_id, [])
    itemsBySale.get(row.sale_id).push(row)
  }

  const variantsByBarcode = new Map(
    (
      await c.query(
        `select id, barcode, product_id from public.product_variants
         where organization_id=$1 and deleted_at is null and barcode is not null`,
        [org],
      )
    ).rows.map((r) => [String(r.barcode), r]),
  )
  const variantsByProductSku = new Map(
    (
      await c.query(
        `select pv.id, pv.barcode, p.base_sku, p.id as product_id
         from public.product_variants pv
         join public.products p on p.id=pv.product_id
         where pv.organization_id=$1 and pv.deleted_at is null and p.deleted_at is null and p.base_sku like 'AMAR-%'`,
        [org],
      )
    ).rows.map((r) => [r.base_sku.replace(/^AMAR-/, ''), r]),
  )

  const mappedLines = new Set(
    (
      await c.query(
        `select source_record_id from public.migration_id_map
         where organization_id=$1 and source_system='amar_solution' and entity_type='sale_item_line'`,
        [org],
      )
    ).rows.map((r) => r.source_record_id),
  )

  async function ensureVariant(line) {
    if (line.barcode && variantsByBarcode.has(line.barcode)) return variantsByBarcode.get(line.barcode)
    if (line.productId && variantsByProductSku.has(String(line.productId))) {
      return variantsByProductSku.get(String(line.productId))
    }
    if (!line.barcode && !line.productId) return null
    if (dryRun) return { id: 'dry-run', product_id: null }

    const baseSku = line.productId ? `AMAR-${line.productId}` : `AMAR-BC-${line.barcode}`
    let productId = (
      await c.query(
        `select id from public.products where organization_id=$1 and deleted_at is null and base_sku=$2 limit 1`,
        [org, baseSku],
      )
    ).rows[0]?.id

    if (!productId) {
      const barcodeForProduct = line.barcode || null
      const insP = await c.query(
        `insert into public.products (
           organization_id, name, base_sku, base_barcode, is_active, track_inventory, description
         ) values ($1,$2,$3,$4,false,true,$5)
         returning id`,
        [
          org,
          String(line.name).slice(0, 200),
          baseSku,
          barcodeForProduct,
          `Historical Amar product recovered from sale line; inactive for POS`,
        ],
      )
      productId = insP.rows[0].id
      stats.products_created += 1
    }

    const variantBarcode = line.barcode || `AMAR-V-${line.productId || crypto.randomUUID().slice(0, 8)}`
    if (variantsByBarcode.has(variantBarcode)) return variantsByBarcode.get(variantBarcode)

    const insV = await c.query(
      `insert into public.product_variants (
         organization_id, product_id, sku, barcode, is_active, purchase_price, selling_price
       ) values ($1,$2,$3,$4,false,0,$5)
       returning id, barcode, product_id`,
      [org, productId, baseSku, variantBarcode, line.unit || 0],
    )
    const variant = insV.rows[0]
    variantsByBarcode.set(String(variant.barcode), variant)
    if (line.productId) variantsByProductSku.set(String(line.productId), variant)
    stats.variants_created += 1
    return variant
  }

  function lineKey(amarSaleId, line, idx) {
    if (line.sourceLineId) return `AMAR-SIL-${line.sourceLineId}`
    const h = crypto
      .createHash('sha1')
      .update(`${amarSaleId}|${line.barcode}|${line.productId}|${line.qty}|${line.unit}|${idx}`)
      .digest('hex')
      .slice(0, 16)
    return `AMAR-SIL-H-${h}`
  }

  function alreadyPresent(existing, line) {
    return existing.some(
      (e) =>
        (line.barcode && String(e.barcode) === line.barcode && Number(e.qty) === Number(line.qty)) ||
        (Number(e.qty) === Number(line.qty) && Number(e.unit_price) === Number(line.unit) && Number(line.unit) > 0),
    )
  }

  for (const sale of sales) {
    stats.sales_scanned += 1
    const amarId = String(sale.client_txn_key).replace(/^AMAR-S-/, '')
    const src = sourceBySaleId.get(amarId)
    if (!src) continue
    const lines = extractLines(src)
    if (!lines.length) {
      stats.already_complete += 1
      continue
    }
    const existing = itemsBySale.get(sale.id) || []
    if (existing.length >= lines.length) {
      stats.already_complete += 1
      continue
    }

    let added = 0
    for (const [idx, line] of lines.entries()) {
      const mapKey = lineKey(amarId, line, idx)
      if (mappedLines.has(mapKey)) {
        stats.lines_idempotent += 1
        continue
      }
      if (alreadyPresent(existing, line)) {
        // mark mapped without insert to avoid duplicates on rerun
        if (!dryRun) {
          await c.query(
            `insert into public.migration_id_map (
               organization_id, source_system, entity_type, source_scope, source_record_id,
               target_table, target_id
             ) values ($1,'amar_solution','sale_item_line','global',$2,'sale_items',$3)
             on conflict do nothing`,
            [org, mapKey, sale.id],
          )
        }
        mappedLines.add(mapKey)
        stats.lines_idempotent += 1
        continue
      }

      try {
        const variant = await ensureVariant(line)
        if (!variant?.id) {
          stats.unresolved_lines += 1
          continue
        }
        if (dryRun) {
          stats.lines_inserted += 1
          added += 1
          continue
        }
        const ins = await c.query(
          `insert into public.sale_items (
             organization_id, sale_id, variant_id, qty, unit_price, line_discount, line_total, cost_price, line_origin
           ) values ($1,$2,$3,$4,$5,0,$6,0,'other')
           returning id`,
          [org, sale.id, variant.id, line.qty, line.unit, line.lineTotal],
        )
        await c.query(
          `insert into public.migration_id_map (
             organization_id, source_system, entity_type, source_scope, source_record_id,
             target_table, target_id
           ) values ($1,'amar_solution','sale_item_line','global',$2,'sale_items',$3)
           on conflict do nothing`,
          [org, mapKey, ins.rows[0].id],
        )
        mappedLines.add(mapKey)
        existing.push({ barcode: line.barcode, qty: line.qty, unit_price: line.unit, variant_id: variant.id })
        stats.lines_inserted += 1
        added += 1
      } catch (err) {
        stats.errors += 1
        console.error(JSON.stringify({ sale: amarId, line: line.sourceLineId, error: err.message }))
      }
    }
    if (added > 0) stats.sales_repaired += 1
  }

  const finalItems = (
    await c.query(
      `select count(*)::int n from public.sale_items si
       join public.sales s on s.id=si.sale_id
       where s.organization_id=$1 and s.deleted_at is null and s.client_txn_key like 'AMAR-S-%' and si.deleted_at is null`,
      [org],
    )
  ).rows[0].n
  stats.final_sale_items = finalItems

  fs.mkdirSync(`${staging}private-reports`, { recursive: true })
  fs.mkdirSync(`${staging}reports`, { recursive: true })
  fs.writeFileSync(`${staging}reports/sale-items-reconcile.json`, JSON.stringify(stats, null, 2))
  fs.writeFileSync(
    `${staging}private-reports/sale-item-reconciliation.json`,
    JSON.stringify({ generated_at: new Date().toISOString(), ...stats }, null, 2),
  )
  console.log(JSON.stringify(stats, null, 2))
} finally {
  await c.end()
}
