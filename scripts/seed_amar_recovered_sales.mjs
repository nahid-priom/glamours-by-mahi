/**
 * Import sales recovered from /order/{id} for return linkage (Mode B, no stock posting).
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
const branchIds = JSON.parse(fs.readFileSync(`${source}BRANCH_MAPPING.json`, 'utf8')).mapping
const money = (v) => Math.max(0, Number.parseFloat(v || 0) || 0)

const rows = zlib
  .gunzipSync(fs.readFileSync(`${source}recovered-sales-from-returns.jsonl.gz`))
  .toString('utf8')
  .trim()
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l))

const c = new Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
await c.connect()
const stats = { source: rows.length, inserted: 0, idempotent: 0, items: 0, unmatched_variant: 0, no_customer: 0 }

try {
  const existing = new Set(
    (
      await c.query(
        `select client_txn_key from public.sales where organization_id=$1 and deleted_at is null and client_txn_key like 'AMAR-S-%'`,
        [org],
      )
    ).rows.map((r) => r.client_txn_key),
  )
  const variants = new Map(
    (
      await c.query(
        `select id, barcode, selling_price, purchase_price from public.product_variants
         where organization_id=$1 and deleted_at is null and barcode is not null`,
        [org],
      )
    ).rows.filter((x) => x.barcode).map((x) => [String(x.barcode), x]),
  )
  const customersByBarcode = new Map(
    (
      await c.query(
        `select id, barcode, phone from public.customers where organization_id=$1 and deleted_at is null`,
        [org],
      )
    ).rows.flatMap((r) => {
      const out = []
      if (r.barcode) out.push([r.barcode, r.id])
      if (r.phone) out.push([`PHONE:${r.phone}`, r.id])
      return out
    }),
  )

  for (let i = 0; i < rows.length; i += 100) {
    const part = rows.slice(i, i + 100)
    await c.query('begin')
    try {
      for (const x of part) {
        const amarId = String(x.id)
        const key = `AMAR-S-${amarId}`
        if (existing.has(key)) {
          stats.idempotent += 1
          continue
        }
        const meta = x._migration || {}
        const biz = String(meta.selling_business || meta.processing_branch || 942)
        const branchId = branchIds[biz]?.branch_id || branchIds['942'].branch_id
        const cust =
          customersByBarcode.get(`AMAR-C-${x.contact_id}`) ||
          customersByBarcode.get(`PHONE:${x.customer?.mobile}`) ||
          null
        if (!cust) stats.no_customer += 1
        const total = money(x.grand_total || x.sub_total || x.final_total_amount)
        const paid = money(x.paid_amount ?? total)
        const due = money(x.due_amount)
        const inv = String(x.invoice_no || key)
        const completed = x.sale_date ? new Date(x.sale_date) : null
        const r = await c.query(
          `insert into public.sales(
             organization_id, branch_id, invoice_no, customer_id, status, payment_status, channel,
             subtotal, discount, tax, shipping, grand_total, paid_total, due_total, change_amount,
             client_txn_key, note, completed_at
           ) values ($1,$2,$3,$4,'completed',$5,'AmarSolution-recovered',$6,$7,0,$8,$9,$10,$11,0,$12,$13,$14)
           returning id`,
          [
            org,
            branchId,
            inv,
            cust,
            due === 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid',
            money(x.sub_total || total),
            money(x.discount),
            money(x.deliverycharge || x.delivery_charge),
            total,
            paid,
            due,
            key,
            `Recovered for return ${meta.return_id || ''}; source=/order/${amarId}`,
            completed,
          ],
        )
        const saleId = r.rows[0].id
        existing.add(key)
        stats.inserted += 1

        for (const it of x.saleProducts || []) {
          const barcode = String(it.barcode?.barcode || it.barcode || '')
          const v = variants.get(barcode)
          if (!v) {
            stats.unmatched_variant += 1
            continue
          }
          const qty = Math.max(0, Number(it.qty) || 1)
          const unit = money(it.price || v.selling_price)
          await c.query(
            `insert into public.sale_items(
               organization_id, sale_id, variant_id, qty, unit_price, line_discount, line_total, cost_price
             ) values ($1,$2,$3,$4,$5,0,$6,$7)`,
            [org, saleId, v.id, qty, unit, unit * qty, money(v.purchase_price)],
          )
          stats.items += 1
        }

        await c.query(
          `insert into public.migration_id_map (
             organization_id, source_system, entity_type, source_scope, source_record_id, target_table, target_id
           ) values ($1,'amar_solution','sale','recovered',$2,'sales',$3)
           on conflict (organization_id, source_system, entity_type, source_scope, source_record_id)
           do update set target_id=excluded.target_id, updated_at=timezone('utc', now())`,
          [org, amarId, saleId],
        )
      }
      await c.query('commit')
    } catch (e) {
      await c.query('rollback')
      throw e
    }
    if (i % 500 === 0) process.stderr.write(`recovered sales ${Math.min(i + 100, rows.length)}/${rows.length}\n`)
  }

  fs.mkdirSync(`${source}reports`, { recursive: true })
  fs.writeFileSync(`${source}reports/recovered-sales-import.json`, JSON.stringify(stats, null, 2))
  console.log(JSON.stringify(stats))
} finally {
  await c.end()
}
