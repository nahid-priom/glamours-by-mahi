/**
 * Create products that exist only on Amar branch catalogs (not HQ)
 * then post their opening stock. Idempotent by base_sku AMAR-{sourceId}.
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
const mapping = JSON.parse(fs.readFileSync(`${staging}BRANCH_MAPPING.json`, 'utf8')).mapping

function readJsonlGz(path) {
  if (!fs.existsSync(path)) return []
  return zlib
    .gunzipSync(fs.readFileSync(path))
    .toString('utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
}

function money(v) {
  return Number.parseFloat(v || 0) || 0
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
  const report = { created_products: 0, posted: 0, skipped: 0, errors: [] }

  try {
    const existingSkus = new Set(
      (
        await c.query(
          `select base_sku from public.products
           where organization_id=$1 and deleted_at is null and base_sku is not null`,
          [org],
        )
      ).rows.map((r) => String(r.base_sku)),
    )
    const existingBarcodes = new Set(
      (
        await c.query(
          `select barcode from public.product_variants
           where organization_id=$1 and deleted_at is null and barcode is not null`,
          [org],
        )
      ).rows.map((r) => String(r.barcode)),
    )

    const catCache = new Map()
    async function categoryId(name) {
      if (!name) return null
      const key = String(name).trim().toLowerCase()
      if (catCache.has(key)) return catCache.get(key)
      await c.query(
        `insert into public.categories(organization_id, name)
         values ($1,$2) on conflict do nothing`,
        [org, String(name).trim()],
      )
      const q = await c.query(
        `select id from public.categories
         where organization_id=$1 and lower(name)=lower($2) and deleted_at is null
         limit 1`,
        [org, String(name).trim()],
      )
      const id = q.rows[0]?.id ?? null
      catCache.set(key, id)
      return id
    }

    const brandCache = new Map()
    async function brandId(name) {
      if (!name) return null
      const key = String(name).trim().toLowerCase()
      if (brandCache.has(key)) return brandCache.get(key)
      await c.query(
        `insert into public.brands(organization_id, name)
         values ($1,$2) on conflict do nothing`,
        [org, String(name).trim()],
      )
      const q = await c.query(
        `select id from public.brands
         where organization_id=$1 and lower(name)=lower($2) and deleted_at is null
         limit 1`,
        [org, String(name).trim()],
      )
      const id = q.rows[0]?.id ?? null
      brandCache.set(key, id)
      return id
    }

    const locByBranch = new Map(
      (
        await c.query(
          `select b.id as branch_id, sl.id as location_id
           from public.branches b
           join public.stock_locations sl
             on sl.branch_id=b.id and sl.deleted_at is null
            and sl.is_active=true and sl.location_type='saleable'
           where b.organization_id=$1 and b.deleted_at is null and b.is_active=true
           order by sl.is_default desc nulls last, sl.name`,
          [org],
        )
      ).rows.map((r) => [r.branch_id, r.location_id]),
    )

    for (const [businessId, meta] of Object.entries(mapping)) {
      const file = `${staging}products-stock-${businessId}.jsonl.gz`
      const products = readJsonlGz(file)
      const branchId = meta.branch_id
      const locationId = locByBranch.get(branchId)
      if (!locationId) continue

      for (const p of products) {
        const qty = qtyOf(p)
        if (qty <= 0) continue

        const baseSku = String(p.sku || `AMAR-${p.id}`)
        const barcode = String(p.barcode || p.barcodeWithSizeColor || '').trim() || null
        const already =
          existingSkus.has(baseSku) ||
          existingSkus.has(`AMAR-${p.id}`) ||
          (barcode && existingBarcodes.has(barcode))

        let variantId = null
        if (already) {
          const hit = await c.query(
            `select pv.id
             from public.product_variants pv
             join public.products pr on pr.id=pv.product_id
             where pv.organization_id=$1 and pv.deleted_at is null and pr.deleted_at is null
               and (
                 pr.base_sku = $2 or pr.base_sku = $3 or pv.sku = $2 or pv.sku = $3
                 or ($4::text is not null and (pv.barcode=$4 or pr.base_barcode=$4))
               )
             limit 1`,
            [org, baseSku, `AMAR-${p.id}`, barcode],
          )
          variantId = hit.rows[0]?.id ?? null
        } else {
          const active = Number(p.status) === 1
          const selling = money(p.discount_selling_price || p.selling_price)
          const prod = await c.query(
            `insert into public.products(
               organization_id, category_id, brand_id, name, product_type, unit,
               base_sku, base_barcode, purchase_price, selling_price, reorder_level,
               is_active, track_inventory, has_variants, status
             ) values (
               $1,$2,$3,$4,'simple','pcs',$5,$6,0,$7,$8,$9,true,false,'active'
             ) returning id`,
            [
              org,
              await categoryId(p.category),
              await brandId(p.brand),
              p.name || `Product ${p.id}`,
              `AMAR-${p.id}`,
              barcode,
              selling,
              money(p.alert_quantity),
              active,
            ],
          )
          const productId = prod.rows[0].id
          const variantName =
            [p.variants?.[0]?.color, p.variants?.[0]?.size].filter(Boolean).join(' / ') ||
            p.name ||
            `Product ${p.id}`
          const variant = await c.query(
            `insert into public.product_variants(
               organization_id, product_id, sku, barcode, name,
               purchase_price, selling_price, is_active
             ) values ($1,$2,$3,$4,$5,0,$6,$7)
             returning id`,
            [
              org,
              productId,
              `AMAR-${p.id}`,
              barcode,
              variantName,
              money(p.variants?.[0]?.discount_selling_price || p.variants?.[0]?.selling_price || selling),
              active,
            ],
          )
          variantId = variant.rows[0].id
          existingSkus.add(`AMAR-${p.id}`)
          if (barcode) existingBarcodes.add(barcode)
          report.created_products += 1
        }

        if (!variantId) {
          report.skipped += 1
          continue
        }

        const idem = `AMAR-OPEN:${businessId}:${p.id}`
        const exists = await c.query(
          `select 1 from public.stock_ledger
           where organization_id=$1 and idempotency_key=$2 and deleted_at is null
           limit 1`,
          [org, idem],
        )
        if (exists.rows.length) {
          report.skipped += 1
          continue
        }

        try {
          await c.query(
            `select public._adjust_inventory(
              $1::uuid,$2::uuid,$3::uuid,$4::uuid,
              $5::numeric,0::numeric,
              'opening','opening_stock',$6::uuid,
              null::uuid,$7::text,$8::text
            )`,
            [
              org,
              branchId,
              variantId,
              locationId,
              qty,
              crypto.randomUUID(),
              `AmarSolution missing-product opening business=${businessId} product=${p.id}`,
              idem,
            ],
          )
          report.posted += 1
        } catch (err) {
          report.errors.push({ businessId, productId: p.id, message: err.message })
        }
      }
    }

    const stock = await c.query(
      `select b.code, coalesce(sum(ib.quantity),0)::numeric qty,
              count(*) filter (where ib.quantity>0)::int nonzero
       from public.branches b
       join public.stock_locations sl on sl.branch_id=b.id and sl.deleted_at is null and sl.location_type='saleable'
       left join public.inventory_balances ib on ib.location_id=sl.id and ib.deleted_at is null
       where b.organization_id=$1 and b.deleted_at is null and b.is_active=true
       group by b.code order by b.code`,
      [org],
    )
    report.stock_by_branch = stock.rows
    fs.mkdirSync(`${staging}reports`, { recursive: true })
    fs.writeFileSync(
      `${staging}reports/missing-branch-products-import.json`,
      JSON.stringify(report, null, 2),
    )
    console.log(JSON.stringify(report, null, 2))
  } finally {
    await c.end()
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
