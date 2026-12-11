/**
 * Idempotent Amar sale-return importer (Mode B: no approve_sales_return stock posting).
 */
import fs from 'node:fs'
import zlib from 'node:zlib'
import crypto from 'node:crypto'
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
  const text = zlib.gunzipSync(fs.readFileSync(`${source}${file}`)).toString('utf8').trim()
  if (!text) return []
  return text.split('\n').filter(Boolean).map((line, i) => {
    try {
      return JSON.parse(line)
    } catch (e) {
      throw new Error(`${file}:${i + 1}: ${e.message}`)
    }
  })
}

const c = new Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
await c.connect()

const stats = {
  source: 0,
  inserted: 0,
  idempotent: 0,
  unlinked_sale: 0,
  no_sale_items: 0,
  failed: 0,
  hq_processing_branch: 0,
  selling_branch_mismatch: 0,
}
const failed = []

try {
  const existingKeys = new Set(
    (
      await c.query(
        `select client_txn_key from public.sale_returns
         where organization_id=$1 and deleted_at is null and client_txn_key like 'AMAR-R-%'`,
        [org],
      )
    ).rows.map((r) => r.client_txn_key),
  )

  const saleMap = new Map(
    (
      await c.query(
        `select id, client_txn_key, branch_id
         from public.sales
         where organization_id=$1 and deleted_at is null and client_txn_key like 'AMAR-S-%'`,
        [org],
      )
    ).rows.map((r) => [r.client_txn_key, r]),
  )

  const itemsBySale = new Map()
  const allItems = await c.query(
    `select si.id, si.sale_id, si.variant_id, si.qty, si.unit_price, si.line_total
     from public.sale_items si
     join public.sales s on s.id = si.sale_id
     where si.organization_id=$1 and si.deleted_at is null
       and s.client_txn_key like 'AMAR-S-%'`,
    [org],
  )
  for (const it of allItems.rows) {
    if (!itemsBySale.has(it.sale_id)) itemsBySale.set(it.sale_id, [])
    itemsBySale.get(it.sale_id).push(it)
  }

  for (const bid of files) {
    const rows = readGz(`returns-${bid}.jsonl.gz`)
    stats.source += rows.length
    if (bid === '942') stats.hq_processing_branch += rows.length
    const processBranch = branchIds[bid]?.branch_id

    const batch = []
    for (const row of rows) {
      const amarReturnId = String(row.id)
      const clientKey = `AMAR-R-${amarReturnId}`
      if (existingKeys.has(clientKey)) {
        stats.idempotent += 1
        continue
      }
      const saleSrc = row.sale || {}
      const amarSaleId = saleSrc.id != null ? String(saleSrc.id) : null
      const sale = amarSaleId ? saleMap.get(`AMAR-S-${amarSaleId}`) : null
      if (!sale) {
        stats.unlinked_sale += 1
        failed.push({
          phase: 'returns',
          source_record_id: amarReturnId,
          error_code: 'UNLINKED_SALE',
          message: `No sale for AMAR-S-${amarSaleId} return ${row.invoice_no}`,
        })
        continue
      }
      const sellingBiz = saleSrc.bussiness_id != null ? String(saleSrc.bussiness_id) : bid
      if (sellingBiz !== bid) stats.selling_branch_mismatch += 1
      const items = itemsBySale.get(sale.id) || []
      if (!items.length) {
        stats.no_sale_items += 1
        failed.push({
          phase: 'returns',
          source_record_id: amarReturnId,
          error_code: 'NO_SALE_ITEMS',
          message: `Sale ${sale.id} has no items`,
        })
        continue
      }
      batch.push({ row, amarReturnId, clientKey, sale, processBranch, sellingBiz, items, bid })
    }

    async function insertOne(x) {
      const total = money(x.row.total_amount)
      const returnId = crypto.randomUUID()
      // Unique return_no: source invoice_no often collides with the original sale invoice.
      const returnNo = `AMAR-R-${x.amarReturnId}`.slice(0, 64)
      const reason = `AmarSolution return ${x.amarReturnId}; source_invoice=${x.row.invoice_no || ''}; processing_branch=${x.bid}; selling_business=${x.sellingBiz}`
      await c.query('begin')
      try {
        await c.query(
          `insert into public.sale_returns (
             id, organization_id, branch_id, sale_id, return_no, status, reason, total,
             client_txn_key, approved_at, created_at, updated_at
           ) values ($1,$2,$3,$4,$5,'completed',$6,$7,$8, timezone('utc', now()), timezone('utc', now()), timezone('utc', now()))
           on conflict do nothing`,
          [
            returnId,
            org,
            x.processBranch || x.sale.branch_id,
            x.sale.id,
            returnNo,
            reason,
            total,
            x.clientKey,
          ],
        )
        const exists = await c.query(
          `select id from public.sale_returns where organization_id=$1 and client_txn_key=$2 and deleted_at is null`,
          [org, x.clientKey],
        )
        const finalId = exists.rows[0]?.id
        if (!finalId) {
          await c.query('rollback')
          stats.failed += 1
          failed.push({
            phase: 'returns',
            source_record_id: x.amarReturnId,
            error_code: 'INSERT_NOOP',
            message: `Could not insert or find return ${x.clientKey}`,
          })
          return
        }
        if (finalId !== returnId) {
          // Already present under client_txn_key
          await c.query('commit')
          existingKeys.add(x.clientKey)
          stats.idempotent += 1
          return
        }

        const weightSum = x.items.reduce((s, it) => s + money(it.line_total), 0) || x.items.length
        let allocated = 0
        const lineRows = []
        for (let li = 0; li < x.items.length; li++) {
          const it = x.items[li]
          const share =
            li === x.items.length - 1
              ? Math.max(0, total - allocated)
              : Math.round(((money(it.line_total) || 1) / weightSum) * total * 100) / 100
          allocated += share
          if (share <= 0 && total > 0) continue
          const qty = Math.min(
            money(it.qty) || 1,
            Math.max(0.001, share > 0 ? share / Math.max(money(it.unit_price), 0.01) : 0),
          )
          lineRows.push([
            org,
            finalId,
            it.id,
            it.variant_id,
            Math.round(qty * 1000) / 1000,
            money(it.unit_price),
            share,
            'sellable',
          ])
        }
        if (!lineRows.length) {
          const it = x.items[0]
          lineRows.push([org, finalId, it.id, it.variant_id, 1, money(it.unit_price), total, 'sellable'])
        }
        for (const r of lineRows) {
          await c.query(
            `insert into public.sale_return_items (
               organization_id, sale_return_id, sale_item_id, variant_id, qty, unit_price, line_total, condition
             ) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
            r,
          )
        }
        await c.query(
          `insert into public.migration_id_map (
             organization_id, source_system, entity_type, source_scope, source_record_id,
             target_table, target_id
           ) values ($1,'amar_solution','sale_return',$2,$3,'sale_returns',$4)
           on conflict (organization_id, source_system, entity_type, source_scope, source_record_id)
           do update set target_id=excluded.target_id, updated_at=timezone('utc', now())`,
          [org, x.bid, x.amarReturnId, finalId],
        )
        await c.query('commit')
        existingKeys.add(x.clientKey)
        stats.inserted += 1
      } catch (e) {
        await c.query('rollback')
        stats.failed += 1
        failed.push({
          phase: 'returns',
          source_record_id: x.amarReturnId,
          error_code: 'INSERT_FAIL',
          message: e.message,
        })
      }
    }

    for (let i = 0; i < batch.length; i += 100) {
      const part = batch.slice(i, i + 100)
      for (const x of part) await insertOne(x)
      if ((i / 100) % 5 === 0) {
        process.stderr.write(`returns progress ${bid}: ${Math.min(i + 100, batch.length)}/${batch.length}\n`)
      }
    }
  }

  fs.mkdirSync(`${source}reports`, { recursive: true })
  fs.writeFileSync(`${source}reports/returns-import-stats.json`, JSON.stringify(stats, null, 2))
  fs.writeFileSync(
    `${source}reports/failed-records.jsonl`,
    failed.map((x) => JSON.stringify(x)).join('\n') + (failed.length ? '\n' : ''),
  )
  console.log(JSON.stringify({ ...stats, failed_sample: failed.slice(0, 5) }))
} finally {
  await c.end()
}
