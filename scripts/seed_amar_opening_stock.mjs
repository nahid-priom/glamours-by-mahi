/**
 * Soft-delete non-Amar branches and post AmarSolution opening stock
 * branch-wise from /products-all?bussiness_id=… stock_qty.
 *
 * Idempotent via stock_ledger.idempotency_key = AMAR-OPEN:{businessId}:{sourceProductId}
 */
import fs from 'node:fs'
import zlib from 'node:zlib'
import { Client } from 'pg'
import { spawnSync } from 'node:child_process'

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

for (const [k, v] of Object.entries(env)) {
  if (!process.env[k]) process.env[k] = v
}

const org = env.MIGRATION_ORG_ID || 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
const staging = `${root}migration/amar-solution/`
const mapping = JSON.parse(fs.readFileSync(`${staging}BRANCH_MAPPING.json`, 'utf8')).mapping
const AMAR_CODES = new Set(['HQ', 'BNG', 'JAM', 'GP', 'MTJ'])

function readJsonlGz(path) {
  if (!fs.existsSync(path)) return []
  const text = zlib.gunzipSync(fs.readFileSync(path)).toString('utf8')
  const out = []
  for (const line of text.split('\n')) {
    if (line.trim()) out.push(JSON.parse(line))
  }
  return out
}

function exportBranchProducts(businessId) {
  const outPath = `${staging}products-stock-${businessId}.jsonl.gz`
  const py = `
from scripts.amar_migration.config import bootstrap_env, STAGING
bootstrap_env()
from scripts.amar_migration.auth import source_login
from scripts.amar_migration.exporter import pages, write_jsonl
session = source_login()
path = STAGING / "products-stock-${businessId}.jsonl.gz"
n = write_jsonl(
  path,
  pages(session, "/products-all", {"perpage": 500, "sort": "id_desc", "bussiness_id": ${businessId}, "status": 1}),
)
print(n)
`
  const res = spawnSync('python3', ['-c', py], {
    cwd: root,
    env: process.env,
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  })
  if (res.status !== 0) {
    throw new Error(`Export ${businessId} failed: ${res.stderr || res.stdout}`)
  }
  console.log(`exported business ${businessId} -> ${outPath.trim()} count=${(res.stdout || '').trim()}`)
  return outPath
}

function qtyOf(product) {
  const variants = Array.isArray(product.variants) ? product.variants : []
  if (variants.length === 1) {
    const vq = Number(variants[0]?.stock_qty)
    if (Number.isFinite(vq) && vq > 0) return vq
  }
  if (variants.length > 1) {
    const sum = variants.reduce((s, v) => s + (Number(v?.stock_qty) || 0), 0)
    if (sum > 0) return sum
  }
  const q = Number(product.stock_qty)
  return Number.isFinite(q) && q > 0 ? q : 0
}

async function main() {
  const c = new Client({
    connectionString: env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  })
  await c.connect()
  const report = {
    soft_deleted_branches: [],
    branches: {},
    posted: 0,
    skipped_zero: 0,
    unmatched: 0,
    already_posted: 0,
    errors: [],
  }

  try {
    // 1) Soft-delete / deactivate non-Amar branches (GGM, ZT, etc.)
    const legacy = await c.query(
      `update public.branches
       set is_active = false,
           deleted_at = coalesce(deleted_at, timezone('utc', now())),
           updated_at = timezone('utc', now())
       where organization_id = $1
         and deleted_at is null
         and upper(coalesce(code, '')) <> all($2::text[])
       returning id, code, name`,
      [org, [...AMAR_CODES]],
    )
    report.soft_deleted_branches = legacy.rows
    console.log('soft-deleted non-Amar branches', legacy.rows)

    // Resolve Amar branch -> saleable location
    const branchRows = (
      await c.query(
        `select b.id, b.code, b.name, sl.id as location_id
         from public.branches b
         join public.stock_locations sl
           on sl.branch_id = b.id
          and sl.deleted_at is null
          and sl.is_active = true
          and sl.location_type = 'saleable'
         where b.organization_id = $1
           and b.deleted_at is null
           and b.is_active = true
           and upper(b.code) = any($2::text[])
         order by sl.is_default desc nulls last, sl.name`,
        [org, [...AMAR_CODES]],
      )
    ).rows

    const locByBranchId = new Map()
    for (const row of branchRows) {
      if (!locByBranchId.has(row.id)) locByBranchId.set(row.id, row)
    }

    // Variant lookup maps
    const variants = (
      await c.query(
        `select pv.id as variant_id, pv.sku, pv.barcode, pv.purchase_price,
                p.id as product_id, p.base_sku, p.base_barcode
         from public.product_variants pv
         join public.products p on p.id = pv.product_id
         where pv.organization_id = $1
           and pv.deleted_at is null
           and p.deleted_at is null`,
        [org],
      )
    ).rows

    const bySku = new Map()
    const byBarcode = new Map()
    for (const v of variants) {
      if (v.sku) bySku.set(String(v.sku), v)
      if (v.base_sku) bySku.set(String(v.base_sku), v)
      if (v.barcode) byBarcode.set(String(v.barcode), v)
      if (v.base_barcode) byBarcode.set(String(v.base_barcode), v)
    }

    function resolveVariant(product) {
      const sourceId = String(product.id)
      const skuCandidates = [
        product.sku ? String(product.sku) : null,
        `AMAR-${sourceId}`,
        product.sku ? `AMAR-${product.sku}` : null,
      ].filter(Boolean)
      for (const sku of skuCandidates) {
        if (bySku.has(sku)) return bySku.get(sku)
      }
      const barcodes = [
        product.barcode,
        product.barcodeWithSizeColor,
        ...(Array.isArray(product.variants) ? product.variants.map((v) => v.barcode) : []),
      ]
        .map((b) => (b == null ? null : String(b).trim()))
        .filter(Boolean)
      for (const bc of barcodes) {
        if (byBarcode.has(bc)) return byBarcode.get(bc)
      }
      return null
    }

    // Actor for ledger (nullable allowed by schema? use null)
    const actor = null

    for (const [businessId, meta] of Object.entries(mapping)) {
      const branchId = meta.branch_id
      const branchMeta = locByBranchId.get(branchId)
      if (!branchMeta?.location_id) {
        report.errors.push(`No saleable location for branch ${meta.target_code} (${branchId})`)
        continue
      }

      const file = exportBranchProducts(Number(businessId))
      const products = readJsonlGz(file)
      const branchReport = {
        business_id: Number(businessId),
        code: meta.target_code,
        products: products.length,
        posted: 0,
        skipped_zero: 0,
        unmatched: 0,
        already_posted: 0,
        qty_sum: 0,
      }

      for (const product of products) {
        const qty = qtyOf(product)
        if (qty <= 0) {
          branchReport.skipped_zero += 1
          report.skipped_zero += 1
          continue
        }

        const variant = resolveVariant(product)
        if (!variant) {
          branchReport.unmatched += 1
          report.unmatched += 1
          continue
        }

        const idem = `AMAR-OPEN:${businessId}:${product.id}`
        const unitCost = Number(variant.purchase_price) || 0
        const refId = cryptoRandomUuid()

        try {
          const before = await c.query(
            `select 1 from public.stock_ledger
             where organization_id = $1 and idempotency_key = $2 and deleted_at is null
             limit 1`,
            [org, idem],
          )
          if (before.rows.length) {
            branchReport.already_posted += 1
            report.already_posted += 1
            continue
          }

          await c.query(
            `select public._adjust_inventory(
              $1::uuid, $2::uuid, $3::uuid, $4::uuid,
              $5::numeric, $6::numeric,
              'opening', 'opening_stock', $7::uuid,
              $8::uuid, $9::text, $10::text
            )`,
            [
              org,
              branchId,
              variant.variant_id,
              branchMeta.location_id,
              qty,
              unitCost,
              refId,
              actor,
              `AmarSolution opening stock business=${businessId} product=${product.id}`,
              idem,
            ],
          )
          branchReport.posted += 1
          branchReport.qty_sum += qty
          report.posted += 1
        } catch (err) {
          report.errors.push({
            business_id: businessId,
            product_id: product.id,
            message: err.message,
          })
        }
      }

      report.branches[meta.target_code] = branchReport
      console.log(JSON.stringify(branchReport))
    }

    const stockCheck = await c.query(
      `select b.code, coalesce(sum(ib.quantity),0)::numeric qty, count(*) filter (where ib.quantity > 0)::int nonzero
       from public.branches b
       join public.stock_locations sl on sl.branch_id = b.id and sl.deleted_at is null and sl.location_type = 'saleable'
       left join public.inventory_balances ib on ib.location_id = sl.id and ib.deleted_at is null
       where b.organization_id = $1 and b.deleted_at is null and b.is_active = true
       group by b.code
       order by b.code`,
      [org],
    )
    report.stock_by_branch = stockCheck.rows

    fs.mkdirSync(`${staging}reports`, { recursive: true })
    fs.writeFileSync(
      `${staging}reports/opening-stock-import.json`,
      JSON.stringify(report, null, 2),
    )
    console.log(JSON.stringify({ ok: true, posted: report.posted, unmatched: report.unmatched, stock_by_branch: report.stock_by_branch }, null, 2))
  } finally {
    await c.end()
  }
}

function cryptoRandomUuid() {
  return globalThis.crypto?.randomUUID?.() ??
    'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
      const r = (Math.random() * 16) | 0
      const v = ch === 'x' ? r : (r & 0x3) | 0x8
      return v.toString(16)
    })
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
