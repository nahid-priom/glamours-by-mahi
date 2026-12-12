/**
 * Create missing historical suppliers referenced by Amar purchases, then import blocked headers.
 * Uses nested supplier_id/name/mobile from purchase JSONL — never invents identities.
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
const branchIds = JSON.parse(fs.readFileSync(`${staging}BRANCH_MAPPING.json`, 'utf8')).mapping
const files = ['942', '969', '1150', '1530', '1893']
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
  source_purchases: 0,
  missing_supplier_ids: 0,
  suppliers_created: 0,
  suppliers_existing: 0,
  purchases_inserted: 0,
  purchases_idempotent: 0,
  still_blocked: 0,
  errors: 0,
}

try {
  const hqBranch = branchIds['942']?.branch_id
  const existingPurchases = new Set(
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

  // Collect missing supplier identities from purchases
  const missing = new Map()
  const blockedPurchases = []
  for (const bid of files) {
    for (const row of readGz(`purchases-${bid}.jsonl.gz`)) {
      stats.source_purchases += 1
      const amarId = String(row.id)
      const key = `AMAR-P-${amarId}`
      const supplierSourceId = String(row.supplier_id ?? '')
      if (!supplierSourceId) continue
      if (existingPurchases.has(key)) continue
      if (suppliers.has(supplierSourceId)) continue
      blockedPurchases.push({ ...row, _branch: bid })
      if (!missing.has(supplierSourceId)) {
        missing.set(supplierSourceId, {
          supplier_id: supplierSourceId,
          name: row.supplier || `Amar Supplier ${supplierSourceId}`,
          mobile: row.supplier_mobile || null,
          branch: bid,
        })
      }
    }
  }
  stats.missing_supplier_ids = missing.size

  for (const [sourceId, info] of missing.entries()) {
    const barcode = `AMAR-S-${sourceId}`
    try {
      const ins = await c.query(
        `insert into public.suppliers (
           organization_id, branch_id, name, phone, barcode, notes, current_due, is_active
         ) values ($1,$2,$3,$4,$5,$6,0,true)
         on conflict do nothing
         returning id`,
        [
          org,
          hqBranch,
          String(info.name).slice(0, 200),
          info.mobile ? String(info.mobile).slice(0, 32) : null,
          barcode,
          `AmarSolution historical supplier ${sourceId}; recovered from purchase header`,
        ],
      )
      let id = ins.rows[0]?.id
      if (!id) {
        const existing = await c.query(
          `select id from public.suppliers where organization_id=$1 and barcode=$2 and deleted_at is null`,
          [org, barcode],
        )
        id = existing.rows[0]?.id
        if (id) stats.suppliers_existing += 1
      } else {
        stats.suppliers_created += 1
      }
      if (id) {
        suppliers.set(sourceId, id)
        await c.query(
          `insert into public.migration_id_map (
             organization_id, source_system, entity_type, source_scope, source_record_id,
             target_table, target_id
           ) values ($1,'amar_solution','supplier','global',$2,'suppliers',$3)
           on conflict do nothing`,
          [org, sourceId, id],
        )
      }
    } catch (err) {
      stats.errors += 1
      console.error(JSON.stringify({ supplier_id: sourceId, error: err.message }))
    }
  }

  // Import previously blocked purchases
  for (const row of blockedPurchases) {
    const amarId = String(row.id)
    const key = `AMAR-P-${amarId}`
    if (existingPurchases.has(key)) {
      stats.purchases_idempotent += 1
      continue
    }
    const supplierId = suppliers.get(String(row.supplier_id))
    if (!supplierId) {
      stats.still_blocked += 1
      continue
    }
    const branchId = branchIds[row._branch]?.branch_id
    const total = money(row.total)
    const paid = money(row.paid)
    const due = money(row.due)
    const invoice = String(row.invoice_no || key).slice(0, 64)
    const note = `AmarSolution purchase ${amarId}; products=${row.products ?? ''}; PARTIAL_DETAIL_AVAILABLE (header only); supplier recovered`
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
      let id = ins.rows[0]?.id
      if (!id) {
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
            `${invoice}-${amarId}`.slice(0, 64),
            supplierId,
            due > 0 ? (paid > 0 ? 'partial' : 'unpaid') : 'paid',
            total,
            paid,
            due,
            key,
            note,
          ],
        )
        id = ins2.rows[0]?.id
      }
      if (id) {
        existingPurchases.add(key)
        stats.purchases_inserted += 1
        await c.query(
          `insert into public.migration_id_map (
             organization_id, source_system, entity_type, source_scope, source_record_id,
             target_table, target_id
           ) values ($1,'amar_solution','purchase',$2,$3,'purchases',$4)
           on conflict do nothing`,
          [org, row._branch, amarId, id],
        )
      } else {
        stats.purchases_idempotent += 1
      }
    } catch (err) {
      stats.errors += 1
      console.error(JSON.stringify({ purchase_id: amarId, error: err.message }))
    }
  }

  const finalPurchases = (
    await c.query(
      `select count(*)::int n from public.purchases
       where organization_id=$1 and deleted_at is null and client_txn_key like 'AMAR-P-%'`,
      [org],
    )
  ).rows[0].n
  const finalSuppliers = (
    await c.query(
      `select count(*)::int n from public.suppliers
       where organization_id=$1 and deleted_at is null`,
      [org],
    )
  ).rows[0].n
  stats.final_purchases_amar = finalPurchases
  stats.final_suppliers = finalSuppliers

  fs.mkdirSync(`${staging}private-reports`, { recursive: true })
  fs.mkdirSync(`${staging}reports`, { recursive: true })
  fs.writeFileSync(`${staging}reports/missing-purchase-suppliers.json`, JSON.stringify(stats, null, 2))
  fs.writeFileSync(
    `${staging}private-reports/purchase-header-reconciliation.json`,
    JSON.stringify({ generated_at: new Date().toISOString(), ...stats }, null, 2),
  )
  console.log(JSON.stringify(stats, null, 2))
} finally {
  await c.end()
}
