/**
 * Idempotent Amar purchases importer (Mode B: headers only, no stock posting).
 * Source list payload has product counts but no nested purchase lines / no detail API.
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
const files = ['942', '969', '1150', '1530', '1893']
const money = (v) => Math.max(0, Number.parseFloat(v || 0) || 0)

function readGz(file) {
  const path = `${source}${file}`
  if (!fs.existsSync(path)) return []
  const text = zlib.gunzipSync(fs.readFileSync(path)).toString('utf8').trim()
  if (!text) return []
  return text.split('\n').filter(Boolean).map((l) => JSON.parse(l))
}

const c = new Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
await c.connect()
const stats = {
  source: 0,
  inserted: 0,
  idempotent: 0,
  missing_supplier: 0,
  failed: 0,
  purchase_returns_source: 0,
  purchase_returns_note: 'header exported; not posted (Mode B / no item detail)',
}

try {
  const existing = new Set(
    (
      await c.query(
        `select client_txn_key from public.purchases
         where organization_id=$1 and deleted_at is null and client_txn_key like 'AMAR-P-%'`,
        [org],
      )
    ).rows.map((r) => r.client_txn_key),
  )

  const suppliers = new Map(
    (
      await c.query(
        `select id, barcode from public.suppliers
         where organization_id=$1 and deleted_at is null and barcode like 'AMAR-S-%'`,
        [org],
      )
    ).rows.map((r) => [r.barcode.replace(/^AMAR-S-/, ''), r.id]),
  )

  for (const bid of files) {
    const rows = readGz(`purchases-${bid}.jsonl.gz`)
    stats.source += rows.length
    const branchId = branchIds[bid]?.branch_id
    for (const row of rows) {
      const amarId = String(row.id)
      const key = `AMAR-P-${amarId}`
      if (existing.has(key)) {
        stats.idempotent += 1
        continue
      }
      const supplierId = suppliers.get(String(row.supplier_id))
      if (!supplierId) {
        stats.missing_supplier += 1
        continue
      }
      const total = money(row.total)
      const paid = money(row.paid)
      const due = money(row.due)
      const invoice = String(row.invoice_no || key).slice(0, 64)
      const note = `AmarSolution purchase ${amarId}; products=${row.products ?? ''}; PARTIAL_DETAIL_AVAILABLE (header only)`
      try {
        const ins = await c.query(
          `insert into public.purchases (
             organization_id, branch_id, invoice_no, supplier_id, status, payment_status,
             subtotal, discount, tax, shipping, grand_total, paid_total, due_total,
             client_txn_key, note, completed_at, created_at, updated_at
           ) values (
             $1,$2,$3,$4,'completed',$5,$6,0,0,0,$6,$7,$8,$9,$10,
             timezone('utc', now()), timezone('utc', now()), timezone('utc', now())
           )
           on conflict do nothing
           returning id`,
          [
            org,
            branchId,
            invoice,
            supplierId,
            due > 0 ? (paid > 0 ? 'partial' : 'unpaid') : 'paid',
            total,
            paid,
            due,
            key,
            note,
          ],
        )
        if (!ins.rows[0]) {
          // conflict on invoice_no — retry with unique invoice
          const ins2 = await c.query(
            `insert into public.purchases (
               organization_id, branch_id, invoice_no, supplier_id, status, payment_status,
               subtotal, discount, tax, shipping, grand_total, paid_total, due_total,
               client_txn_key, note, completed_at, created_at, updated_at
             ) values (
               $1,$2,$3,$4,'completed',$5,$6,0,0,0,$6,$7,$8,$9,$10,
               timezone('utc', now()), timezone('utc', now()), timezone('utc', now())
             )
             on conflict do nothing
             returning id`,
            [
              org,
              branchId,
              key.slice(0, 64),
              supplierId,
              due > 0 ? (paid > 0 ? 'partial' : 'unpaid') : 'paid',
              total,
              paid,
              due,
              key,
              note,
            ],
          )
          if (!ins2.rows[0]) {
            stats.idempotent += 1
            existing.add(key)
            continue
          }
          await c.query(
            `insert into public.migration_id_map (
               organization_id, source_system, entity_type, source_scope, source_record_id, target_table, target_id
             ) values ($1,'amar_solution','purchase',$2,$3,'purchases',$4)
             on conflict (organization_id, source_system, entity_type, source_scope, source_record_id)
             do update set target_id=excluded.target_id, updated_at=timezone('utc', now())`,
            [org, bid, amarId, ins2.rows[0].id],
          )
        } else {
          await c.query(
            `insert into public.migration_id_map (
               organization_id, source_system, entity_type, source_scope, source_record_id, target_table, target_id
             ) values ($1,'amar_solution','purchase',$2,$3,'purchases',$4)
             on conflict (organization_id, source_system, entity_type, source_scope, source_record_id)
             do update set target_id=excluded.target_id, updated_at=timezone('utc', now())`,
            [org, bid, amarId, ins.rows[0].id],
          )
        }
        existing.add(key)
        stats.inserted += 1
      } catch (e) {
        stats.failed += 1
        if (stats.failed <= 5) console.error('purchase fail', amarId, e.message)
      }
    }
  }

  stats.purchase_returns_source = files.reduce(
    (n, bid) => n + readGz(`purchase-returns-${bid}.jsonl.gz`).length,
    0,
  )

  fs.mkdirSync(`${source}reports`, { recursive: true })
  fs.writeFileSync(`${source}reports/purchases-import-stats.json`, JSON.stringify(stats, null, 2))
  fs.writeFileSync(
    `${source}private-reports/PURCHASE_PAYMENT_DISCOVERY.md`,
    `# Purchase / payment discovery\n\n- Purchases exported: ${stats.source}\n- Purchases inserted: ${stats.inserted}\n- Idempotent: ${stats.idempotent}\n- Missing supplier: ${stats.missing_supplier}\n- Purchase returns exported: ${stats.purchase_returns_source} (not posted — no item detail)\n- Customer collections / supplier payments: summary endpoints available with tiny totals; party current_due retained as Mode B AR/AP.\n- Stock APIs: blocked (404). Opening stock not auto-posted.\n`,
  )
  console.log(JSON.stringify(stats))
} finally {
  await c.end()
}
