/**
 * Replace proportional estimated sale_return_items with actual Amar return lines
 * when authoritative detail export is available.
 *
 * Mode B: soft-delete estimated lines and insert verified lines; NO stock posting.
 * Marks unmatched actual lines in private evidence; preserves return headers.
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
const dryRun = process.argv.includes('--dry-run')
const money = (v) => Math.max(0, Number.parseFloat(v || 0) || 0)

function readGz(file) {
  const path = `${staging}${file}`
  if (!fs.existsSync(path)) return []
  const text = zlib.gunzipSync(fs.readFileSync(path)).toString('utf8').trim()
  if (!text) return []
  return text.split('\n').filter(Boolean).map((l) => JSON.parse(l))
}

function decodeHtmlEntities(s) {
  return String(s || '')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#039;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(Number.parseInt(n, 16)))
}

function normName(s) {
  return decodeHtmlEntities(s)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

const c = new Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
await c.connect()

const stats = {
  dry_run: dryRun,
  returns_with_detail: 0,
  actual_lines: 0,
  replaced_returns: 0,
  soft_deleted_estimated: 0,
  inserted_verified: 0,
  unmatched_name: 0,
  no_sale_items: 0,
  skipped_empty_detail: 0,
  already_verified: 0,
  errors: 0,
}
const unmatched = []

try {
  const returns = new Map(
    (
      await c.query(
        `select id, client_txn_key, sale_id from public.sale_returns
         where organization_id=$1 and deleted_at is null and client_txn_key like 'AMAR-R-%'`,
        [org],
      )
    ).rows.map((r) => [r.client_txn_key.replace(/^AMAR-R-/, ''), r]),
  )

  const saleItemsBySale = new Map()
  const saleItemRows = await c.query(
    `select si.id, si.sale_id, si.variant_id, si.qty, si.unit_price, si.line_total,
            coalesce(p.name, '') as product_name, coalesce(pv.barcode, '') as barcode
     from public.sale_items si
     join public.sales s on s.id = si.sale_id
     join public.product_variants pv on pv.id = si.variant_id
     join public.products p on p.id = pv.product_id
     where si.organization_id=$1 and si.deleted_at is null and s.client_txn_key like 'AMAR-S-%'`,
    [org],
  )
  for (const row of saleItemRows.rows) {
    if (!saleItemsBySale.has(row.sale_id)) saleItemsBySale.set(row.sale_id, [])
    saleItemsBySale.get(row.sale_id).push(row)
  }

  const variantsByName = new Map()
  const catalog = await c.query(
    `select pv.id as variant_id, p.name
     from public.product_variants pv
     join public.products p on p.id = pv.product_id
     where pv.organization_id=$1 and pv.deleted_at is null and p.deleted_at is null`,
    [org],
  )
  for (const row of catalog.rows) {
    const key = normName(row.name)
    if (!variantsByName.has(key)) variantsByName.set(key, row.variant_id)
  }

  const verifiedMap = new Set(
    (
      await c.query(
        `select source_record_id from public.migration_id_map
         where organization_id=$1 and source_system='amar_solution' and entity_type='sale_return_item_verified'`,
        [org],
      )
    ).rows.map((r) => r.source_record_id),
  )

  for (const bid of branches) {
    for (const row of readGz(`return-items-${bid}.jsonl.gz`)) {
      const items = Array.isArray(row.items) ? row.items : []
      stats.returns_with_detail += 1
      stats.actual_lines += items.length
      if (!items.length) {
        stats.skipped_empty_detail += 1
        continue
      }
      const ret = returns.get(String(row.return_id))
      if (!ret) continue

      const verifyKey = `AMAR-RIV-${row.return_id}`
      if (verifiedMap.has(verifyKey)) {
        stats.already_verified += 1
        continue
      }

      const saleItems = saleItemsBySale.get(ret.sale_id) || []
      const usedSaleItem = new Set()
      const resolved = []
      for (const [idx, item] of items.entries()) {
        const name = normName(item.product_name)
        let match = null
        for (const si of saleItems) {
          if (usedSaleItem.has(si.id)) continue
          if (normName(si.product_name) === name) {
            match = { ...si, via: 'sale_item_name' }
            break
          }
        }
        if (!match) {
          const vid = variantsByName.get(name)
          if (vid) match = { id: null, variant_id: vid, via: 'catalog_name' }
        }
        if (!match) {
          stats.unmatched_name += 1
          unmatched.push({
            return_id: row.return_id,
            product_name: item.product_name,
            qty: item.quantity,
            unit_price: item.unit_price,
          })
          continue
        }
        if (match.id) usedSaleItem.add(match.id)
        resolved.push({
          source_line_index: idx,
          sale_item_id: match.id,
          variant_id: match.variant_id,
          qty: Number(item.quantity),
          unit_price: money(item.unit_price),
          line_total: money(item.line_total ?? Number(item.quantity) * Number(item.unit_price)),
          via: match.via,
        })
      }

      if (!resolved.length) {
        stats.no_sale_items += 1
        continue
      }

      if (dryRun) {
        stats.replaced_returns += 1
        stats.inserted_verified += resolved.length
        continue
      }

      try {
        await c.query('begin')
        const existing = await c.query(
          `select id from public.sale_return_items
           where organization_id=$1 and sale_return_id=$2 and deleted_at is null`,
          [org, ret.id],
        )
        if (existing.rows.length) {
          await c.query(
            `update public.sale_return_items
             set deleted_at = timezone('utc', now()),
                 updated_at = timezone('utc', now())
             where organization_id=$1 and sale_return_id=$2 and deleted_at is null`,
            [org, ret.id],
          )
          stats.soft_deleted_estimated += existing.rows.length
        }
        for (const line of resolved) {
          const ins = await c.query(
            `insert into public.sale_return_items (
               organization_id, sale_return_id, sale_item_id, variant_id, qty, unit_price, line_total, condition
             ) values ($1,$2,$3,$4,$5,$6,$7,$8)
             returning id`,
            [
              org,
              ret.id,
              line.sale_item_id,
              line.variant_id,
              line.qty,
              line.unit_price,
              line.line_total,
              'sellable',
            ],
          )
          await c.query(
            `insert into public.migration_id_map (
               organization_id, source_system, entity_type, source_scope, source_record_id,
               target_table, target_id
             ) values ($1,'amar_solution','sale_return_item_line',$2,$3,'sale_return_items',$4)
             on conflict do nothing`,
            [org, String(bid), `AMAR-RIL-${row.return_id}-${line.source_line_index}`, ins.rows[0].id],
          )
          stats.inserted_verified += 1
        }
        await c.query(
          `insert into public.migration_id_map (
             organization_id, source_system, entity_type, source_scope, source_record_id,
             target_table, target_id
           ) values ($1,'amar_solution','sale_return_item_verified',$2,$3,'sale_returns',$4)
           on conflict do nothing`,
          [org, String(bid), verifyKey, ret.id],
        )
        await c.query('commit')
        verifiedMap.add(verifyKey)
        stats.replaced_returns += 1
      } catch (err) {
        await c.query('rollback')
        stats.errors += 1
        console.error(JSON.stringify({ return_id: row.return_id, error: err.message }))
      }
    }
  }

  const liveItems = (
    await c.query(
      `select
         count(*)::int total,
         count(*) filter (where sri.deleted_at is null)::int live
       from public.sale_return_items sri
       join public.sale_returns sr on sr.id = sri.sale_return_id
       where sr.organization_id=$1 and sr.deleted_at is null and sr.client_txn_key like 'AMAR-R-%'
         and sri.deleted_at is null`,
      [org],
    )
  ).rows[0]
  const verifiedReturns = (
    await c.query(
      `select count(*)::int n from public.migration_id_map
       where organization_id=$1 and entity_type='sale_return_item_verified'`,
      [org],
    )
  ).rows[0].n
  stats.live_return_items = liveItems
  stats.verified_returns_mapped = verifiedReturns

  fs.mkdirSync(`${staging}private-reports`, { recursive: true })
  fs.mkdirSync(`${staging}reports`, { recursive: true })
  fs.writeFileSync(`${staging}reports/return-items-verify.json`, JSON.stringify(stats, null, 2))
  fs.writeFileSync(
    `${staging}private-reports/return-item-verification.json`,
    JSON.stringify({ generated_at: new Date().toISOString(), ...stats, unmatched_sample: unmatched.slice(0, 100) }, null, 2),
  )
  const csv = ['return_id,product_name,qty,unit_price']
  for (const u of unmatched.slice(0, 5000)) {
    csv.push([u.return_id, JSON.stringify(u.product_name), u.qty, u.unit_price].join(','))
  }
  fs.writeFileSync(`${staging}private-reports/return-item-unmatched.csv`, csv.join('\n'))
  console.log(JSON.stringify(stats, null, 2))
} finally {
  await c.end()
}
