/**
 * Import Amar purchase line items (Mode B: lines only, NO stock posting).
 * Source: migration/amar-solution/purchase-items-{businessId}.jsonl.gz
 * Idempotent via migration_id_map entity_type=purchase_item source_record_id=AMAR-PI-{sourceItemId}
 * Also skips purchases that already have matching item counts with same barcodes.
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
const staging = `${root}migration/amar-solution/`
const branches = ['942', '969', '1150', '1530', '1893']
const money = (v) => Math.max(0, Number.parseFloat(v || 0) || 0)

function readGz(file) {
  const path = `${staging}${file}`
  if (!fs.existsSync(path)) return []
  const text = zlib.gunzipSync(fs.readFileSync(path)).toString('utf8').trim()
  if (!text) return []
  return text.split('\n').filter(Boolean).map((l) => JSON.parse(l))
}

const c = new Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
await c.connect()

const stats = {
  headers: 0,
  inserted_items: 0,
  idempotent_items: 0,
  unmatched_barcode: 0,
  missing_purchase: 0,
  purchases_with_items: 0,
  errors: 0,
}

try {
  const purchases = new Map(
    (
      await c.query(
        `select id, client_txn_key from public.purchases
         where organization_id=$1 and deleted_at is null and client_txn_key like 'AMAR-P-%'`,
        [org],
      )
    ).rows.map((r) => [r.client_txn_key.replace(/^AMAR-P-/, ''), r.id]),
  )

  const variants = new Map(
    (
      await c.query(
        `select id, barcode from public.product_variants
         where organization_id=$1 and deleted_at is null and barcode is not null`,
        [org],
      )
    ).rows.map((r) => [String(r.barcode), r.id]),
  )

  const mappedItems = new Set(
    (
      await c.query(
        `select source_record_id from public.migration_id_map
         where organization_id=$1 and source_system='amar_solution' and entity_type='purchase_item'`,
        [org],
      )
    ).rows.map((r) => r.source_record_id),
  )

  for (const bid of branches) {
    const rows = readGz(`purchase-items-${bid}.jsonl.gz`)
    for (const row of rows) {
      stats.headers += 1
      const purchaseId = purchases.get(String(row.purchase_id))
      if (!purchaseId) {
        stats.missing_purchase += 1
        continue
      }
      const items = Array.isArray(row.items) ? row.items : []
      if (!items.length) continue
      let added = 0
      for (const item of items) {
        const sourceItemId = String(item.id)
        const mapKey = `AMAR-PI-${sourceItemId}`
        if (mappedItems.has(mapKey)) {
          stats.idempotent_items += 1
          continue
        }
        const barcode = String(item.barcode || '').trim()
        const variantId = barcode ? variants.get(barcode) : null
        if (!variantId) {
          stats.unmatched_barcode += 1
          continue
        }
        const qty = Number(item.quantity)
        if (!(qty > 0)) continue
        const unitCost = money(item.price)
        const lineTotal = money(item.total ?? item.subtotal ?? unitCost * qty)
        try {
          const ins = await c.query(
            `insert into public.purchase_items (
               organization_id, purchase_id, variant_id, qty, unit_cost, line_discount, line_total
             ) values ($1,$2,$3,$4,$5,0,$6)
             returning id`,
            [org, purchaseId, variantId, qty, unitCost, lineTotal],
          )
          const targetId = ins.rows[0].id
          await c.query(
            `insert into public.migration_id_map (
               organization_id, source_system, entity_type, source_scope, source_record_id,
               target_table, target_id
             ) values ($1,'amar_solution','purchase_item',$2,$3,'purchase_items',$4)
             on conflict (organization_id, source_system, entity_type, source_scope, source_record_id)
             do nothing`,
            [org, String(bid), mapKey, targetId],
          )
          mappedItems.add(mapKey)
          stats.inserted_items += 1
          added += 1
        } catch (err) {
          stats.errors += 1
          console.error(JSON.stringify({ purchase_id: row.purchase_id, item_id: item.id, error: err.message }))
        }
      }
      if (added > 0) stats.purchases_with_items += 1
    }
  }

  const finalCount = (
    await c.query(
      `select count(*)::int n from public.purchase_items pi
       join public.purchases p on p.id=pi.purchase_id
       where p.organization_id=$1 and p.deleted_at is null and p.client_txn_key like 'AMAR-P-%'
         and pi.deleted_at is null`,
      [org],
    )
  ).rows[0].n
  stats.final_purchase_items = finalCount

  fs.mkdirSync(`${staging}reports`, { recursive: true })
  fs.mkdirSync(`${staging}private-reports`, { recursive: true })
  fs.writeFileSync(`${staging}reports/purchase-items-import.json`, JSON.stringify(stats, null, 2))
  fs.writeFileSync(
    `${staging}private-reports/purchase-item-reconciliation.json`,
    JSON.stringify({ generated_at: new Date().toISOString(), ...stats }, null, 2),
  )
  console.log(JSON.stringify(stats, null, 2))
} finally {
  await c.end()
}
