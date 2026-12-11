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
const sourceDir = `${root}migration/amar-solution/`
const slug = (s) => String(s ?? '').trim().toLowerCase()

function readGz(file) {
  const text = zlib.gunzipSync(fs.readFileSync(`${sourceDir}${file}`)).toString('utf8').trim()
  if (!text) return []
  return text.split('\n').filter(Boolean).map((l) => JSON.parse(l))
}

const c = new Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
await c.connect()
try {
  const products = [...readGz('products.jsonl.gz'), ...readGz('inactive-products.jsonl.gz')]
  const customers = readGz('customers.jsonl.gz')
  const suppliers = readGz('suppliers.jsonl.gz')

  const prodCount = (await c.query(`select count(*)::int c from public.products where organization_id=$1 and deleted_at is null`, [org])).rows[0].c
  const custCount = (await c.query(`select count(*)::int c from public.customers where organization_id=$1 and deleted_at is null`, [org])).rows[0].c
  const supCount = (await c.query(`select count(*)::int c from public.suppliers where organization_id=$1 and deleted_at is null`, [org])).rows[0].c
  const amarCustomers = (
    await c.query(
      `select count(*)::int c from public.customers where organization_id=$1 and deleted_at is null and barcode like 'AMAR-C-%'`,
      [org],
    )
  ).rows[0].c
  const amarSuppliers = (
    await c.query(
      `select barcode, name from public.suppliers where organization_id=$1 and deleted_at is null and barcode like 'AMAR-S-%'`,
      [org],
    )
  ).rows
  const mappedSupIds = new Set(amarSuppliers.map((x) => x.barcode.replace(/^AMAR-S-/, '')))
  const missingSuppliers = suppliers.filter((s) => !mappedSupIds.has(String(s.id)))
  const sourceSupNames = new Map()
  const dupNames = []
  for (const s of suppliers) {
    const key = slug(s.name)
    if (sourceSupNames.has(key)) dupNames.push({ id: s.id, name: s.name, other: sourceSupNames.get(key) })
    else sourceSupNames.set(key, s.id)
  }

  // Map existing customers into migration_id_map when table exists
  let mappedCustomers = 0
  try {
    const rows = (
      await c.query(
        `select id, barcode from public.customers
         where organization_id=$1 and deleted_at is null and barcode like 'AMAR-C-%'`,
        [org],
      )
    ).rows
    for (const r of rows) {
      const sid = r.barcode.replace(/^AMAR-C-/, '')
      await c.query(
        `insert into public.migration_id_map (
           organization_id, source_system, entity_type, source_scope, source_record_id, target_table, target_id
         ) values ($1,'amar_solution','customer','global',$2,'customers',$3)
         on conflict (organization_id, source_system, entity_type, source_scope, source_record_id)
         do update set target_id=excluded.target_id, updated_at=timezone('utc', now())`,
        [org, sid, r.id],
      )
      mappedCustomers += 1
    }
  } catch (e) {
    if (!String(e.message).includes('migration_id_map')) throw e
  }

  const out = {
    source_products: products.length,
    target_products: prodCount,
    source_customers: customers.length,
    target_customers: custCount,
    amar_customers: amarCustomers,
    source_suppliers: suppliers.length,
    target_suppliers: supCount,
    amar_suppliers: amarSuppliers.length,
    supplier_name_dupes_in_source: dupNames.length,
    missing_supplier_source_ids: missingSuppliers.map((s) => ({ id: s.id, name: s.name })),
    mapped_customers_to_id_map: mappedCustomers,
  }
  fs.mkdirSync(`${sourceDir}reports`, { recursive: true })
  fs.writeFileSync(`${sourceDir}reports/master-reconciliation.json`, JSON.stringify(out, null, 2))
  console.log(JSON.stringify(out))
} finally {
  await c.end()
}
