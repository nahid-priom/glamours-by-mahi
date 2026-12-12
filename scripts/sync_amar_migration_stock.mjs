/**
 * Sync saleable inventory to Amar per-branch stock_qty (products-all),
 * then reconcile totals against amarsolution_migration_data stock reports.
 *
 * Mode B: adjusts inventory via _adjust_inventory deltas (no sale/return replay).
 * Idempotent keys: AMAR-SYNC-20261211:{businessId}:{sourceProductId}:{signedDelta}
 *
 * Usage:
 *   node scripts/sync_amar_migration_stock.mjs           # re-export + sync
 *   node scripts/sync_amar_migration_stock.mjs --use-cached
 *   node scripts/sync_amar_migration_stock.mjs --dry-run
 */
import fs from 'node:fs'
import zlib from 'node:zlib'
import { spawnSync } from 'node:child_process'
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
for (const [k, v] of Object.entries(env)) {
  if (!process.env[k]) process.env[k] = v
}

const org = env.MIGRATION_ORG_ID || 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
const staging = `${root}migration/amar-solution/`
const pack = `${root}amarsolution_migration_data/`
const mapping = JSON.parse(fs.readFileSync(`${staging}BRANCH_MAPPING.json`, 'utf8')).mapping
const dryRun = process.argv.includes('--dry-run')
const useCached = process.argv.includes('--use-cached')
const SYNC_TAG = 'AMAR-SYNC-20261211'

function readJsonlGz(path) {
  if (!fs.existsSync(path)) return []
  const text = zlib.gunzipSync(fs.readFileSync(path)).toString('utf8')
  return text
    .split('\n')
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l))
}

function exportBranchProducts(businessId) {
  const outPath = `${staging}products-stock-${businessId}.jsonl.gz`
  if (useCached && fs.existsSync(outPath)) {
    console.log(`cached ${outPath}`)
    return outPath
  }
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
  console.log(`exported business ${businessId} count=${(res.stdout || '').trim()}`)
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

function parseBranchwisePackageQty() {
  // Sum Stock Qty from Branchwise XLSX via unzip XML (no openpyxl required)
  const path = `${pack}03_all_reports_xlsx/BranchwiseProductStockReport_2026-12-11_11-36am.xlsx`
  if (!fs.existsSync(path)) return null
  const py = `
import zipfile, xml.etree.ElementTree as ET
ns={'m':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
z=zipfile.ZipFile(${JSON.stringify(path)})
ss=[]
root=ET.fromstring(z.read('xl/sharedStrings.xml'))
for si in root.findall('m:si', ns):
  ss.append(''.join(t.text or '' for t in si.findall('.//m:t', ns)))
sheet=ET.fromstring(z.read('xl/worksheets/sheet1.xml'))
def cell_val(c):
  t=c.attrib.get('t'); v=c.find('m:v', ns)
  if v is None: return None
  if t=='s': return ss[int(v.text)]
  return v.text
in_data=False; qty=0; n=0
for r in sheet.findall('m:sheetData/m:row', ns):
  vals=[cell_val(c) for c in r.findall('m:c', ns)]
  if vals and vals[0]=='SL':
    in_data=True; continue
  if not in_data: continue
  if not vals or not str(vals[0] or '').replace('.','').isdigit():
    continue
  try:
    qty+=float(vals[4] or 0); n+=1
  except: pass
print(n, qty)
`
  const res = spawnSync('python3', ['-c', py], { encoding: 'utf8' })
  if (res.status !== 0) return null
  const [n, qty] = (res.stdout || '').trim().split(/\s+/).map(Number)
  return { rows: n, qty }
}

const c = new Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
await c.connect()

const report = {
  dry_run: dryRun,
  use_cached: useCached,
  sync_tag: SYNC_TAG,
  branches: {},
  adjusted: 0,
  already_synced: 0,
  unmatched: 0,
  zeroed: 0,
  errors: [],
  package_branchwise: null,
}

try {
  const locByBranchId = new Map(
    (
      await c.query(
        `select b.id as branch_id, b.code, sl.id as location_id
         from public.branches b
         join public.stock_locations sl on sl.branch_id=b.id
           and sl.deleted_at is null and sl.location_type='saleable'
         where b.organization_id=$1 and b.deleted_at is null and b.is_active=true`,
        [org],
      )
    ).rows.map((r) => [r.branch_id, r]),
  )

  const variants = (
    await c.query(
      `select pv.id as variant_id, pv.barcode, pv.purchase_price, p.base_sku, p.base_barcode
       from public.product_variants pv
       join public.products p on p.id=pv.product_id
       where pv.organization_id=$1 and pv.deleted_at is null and p.deleted_at is null`,
      [org],
    )
  ).rows
  const byBarcode = new Map()
  const bySku = new Map()
  for (const v of variants) {
    if (v.barcode) byBarcode.set(String(v.barcode).trim(), v)
    if (v.base_barcode) byBarcode.set(String(v.base_barcode).trim(), v)
    if (v.base_sku) bySku.set(String(v.base_sku).trim(), v)
  }

  function resolveVariant(product) {
    const barcodes = [
      product.barcode,
      product.barcodeWithSizeColor,
      ...(Array.isArray(product.variants) ? product.variants.map((v) => v.barcode) : []),
    ]
      .map((x) => String(x || '').trim())
      .filter(Boolean)
    for (const bc of barcodes) {
      if (byBarcode.has(bc)) return byBarcode.get(bc)
    }
    const sku = `AMAR-${product.id}`
    if (bySku.has(sku)) return bySku.get(sku)
    return null
  }

  // Desired qty map: location_id|variant_id -> {qty, businessId, productId, branchId, unitCost}
  const desired = new Map()
  let sourceQtyTotal = 0

  for (const [businessId, meta] of Object.entries(mapping)) {
    const branchMeta = locByBranchId.get(meta.branch_id)
    if (!branchMeta?.location_id) {
      report.errors.push(`No saleable location for ${meta.target_code}`)
      continue
    }
    const file = exportBranchProducts(Number(businessId))
    const products = readJsonlGz(file)
    const br = {
      business_id: Number(businessId),
      code: meta.target_code,
      products: products.length,
      source_qty: 0,
      unmatched: 0,
      target_rows: 0,
    }
    for (const product of products) {
      const qty = qtyOf(product)
      if (qty <= 0) continue
      const variant = resolveVariant(product)
      if (!variant) {
        br.unmatched += 1
        report.unmatched += 1
        continue
      }
      const key = `${branchMeta.location_id}|${variant.variant_id}`
      const prev = desired.get(key)
      const nextQty = (prev?.qty || 0) + qty
      desired.set(key, {
        qty: nextQty,
        businessId,
        productId: product.id,
        branchId: meta.branch_id,
        locationId: branchMeta.location_id,
        variantId: variant.variant_id,
        unitCost: Number(variant.purchase_price) || 0,
      })
      br.source_qty += qty
      sourceQtyTotal += qty
      br.target_rows += 1
    }
    report.branches[meta.target_code] = br
    console.log(JSON.stringify(br))
  }

  // Current balances on Amar saleable locations
  const amarLocIds = [...locByBranchId.values()].map((x) => x.location_id)
  const current = (
    await c.query(
      `select location_id, variant_id, quantity::numeric qty
       from public.inventory_balances
       where organization_id=$1 and deleted_at is null and location_id = any($2::uuid[])`,
      [org, amarLocIds],
    )
  ).rows
  const currentMap = new Map(current.map((r) => [`${r.location_id}|${r.variant_id}`, Number(r.qty)]))

  // Zero keys that exist in current but not desired (or desired 0)
  const allKeys = new Set([...desired.keys(), ...currentMap.keys()])
  for (const key of allKeys) {
    const want = desired.get(key)?.qty || 0
    const have = currentMap.get(key) || 0
    const delta = Math.round((want - have) * 1000) / 1000
    if (Math.abs(delta) < 0.0005) continue

    const meta =
      desired.get(key) ||
      (() => {
        const [locationId, variantId] = key.split('|')
        const loc = [...locByBranchId.values()].find((x) => x.location_id === locationId)
        return {
          qty: 0,
          businessId: '0',
          productId: `zero-${variantId.slice(0, 8)}`,
          branchId: loc?.branch_id,
          locationId,
          variantId,
          unitCost: 0,
        }
      })()

    if (!meta.branchId) continue

    const idem = `${SYNC_TAG}:${meta.businessId}:${meta.productId}:${delta}`
    if (!dryRun) {
      const exists = await c.query(
        `select 1 from public.stock_ledger
         where organization_id=$1 and idempotency_key=$2 and deleted_at is null limit 1`,
        [org, idem],
      )
      if (exists.rows.length) {
        report.already_synced += 1
        continue
      }
      try {
        await c.query(
          `select public._adjust_inventory(
             $1::uuid, $2::uuid, $3::uuid, $4::uuid,
             $5::numeric, $6::numeric,
             'adjustment', 'stock_sync', $7::uuid,
             $8::uuid, $9::text, $10::text
           )`,
          [
            org,
            meta.branchId,
            meta.variantId,
            meta.locationId,
            delta,
            meta.unitCost,
            cryptoRandomUuid(),
            null,
            `${SYNC_TAG} set ${have} -> ${want} product=${meta.productId}`,
            idem,
          ],
        )
        report.adjusted += 1
        if (want === 0 && have !== 0) report.zeroed += 1
      } catch (err) {
        report.errors.push({ key, delta, message: err.message })
      }
    } else {
      report.adjusted += 1
      if (want === 0 && have !== 0) report.zeroed += 1
    }
  }

  const stockCheck = await c.query(
    `select b.code, coalesce(sum(ib.quantity),0)::numeric qty,
            count(*) filter (where ib.quantity <> 0)::int nonzero
     from public.branches b
     join public.stock_locations sl on sl.branch_id=b.id and sl.deleted_at is null and sl.location_type='saleable'
     left join public.inventory_balances ib on ib.location_id=sl.id and ib.deleted_at is null
     where b.organization_id=$1 and b.deleted_at is null and b.is_active=true
     group by b.code order by b.code`,
    [org],
  )
  report.stock_by_branch = stockCheck.rows
  report.source_qty_total = sourceQtyTotal
  report.live_qty_total = stockCheck.rows.reduce((s, r) => s + Number(r.qty), 0)
  report.package_branchwise = parseBranchwisePackageQty()
  report.diff_live_vs_source = Math.round((report.live_qty_total - sourceQtyTotal) * 1000) / 1000
  report.diff_live_vs_package = report.package_branchwise
    ? Math.round((report.live_qty_total - report.package_branchwise.qty) * 1000) / 1000
    : null

  fs.mkdirSync(`${staging}private-reports`, { recursive: true })
  fs.mkdirSync(`${staging}reports`, { recursive: true })
  fs.writeFileSync(
    `${staging}private-reports/stock-sync-20261211.json`,
    JSON.stringify({ generated_at: new Date().toISOString(), ...report }, null, 2),
  )
  fs.writeFileSync(`${staging}reports/stock-sync-migration-data.json`, JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report, null, 2))
} catch (err) {
  console.error(err)
  process.exitCode = 1
} finally {
  await c.end()
}

function cryptoRandomUuid() {
  return (
    globalThis.crypto?.randomUUID?.() ??
    'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
      const r = (Math.random() * 16) | 0
      const v = ch === 'x' ? r : (r & 0x3) | 0x8
      return v.toString(16)
    })
  )
}
