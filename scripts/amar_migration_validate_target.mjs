import fs from 'node:fs'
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

const queries = [
  ['products', `select count(*)::int c from public.products where organization_id=$1 and deleted_at is null`],
  ['product_variants', `select count(*)::int c from public.product_variants where organization_id=$1 and deleted_at is null`],
  ['customers', `select count(*)::int c from public.customers where organization_id=$1 and deleted_at is null`],
  ['suppliers', `select count(*)::int c from public.suppliers where organization_id=$1 and deleted_at is null`],
  ['sales', `select count(*)::int c from public.sales where organization_id=$1 and deleted_at is null`],
  ['sales_amar', `select count(*)::int c from public.sales where organization_id=$1 and deleted_at is null and client_txn_key like 'AMAR-S-%'`],
  ['sale_items', `select count(*)::int c from public.sale_items where organization_id=$1 and deleted_at is null`],
  ['sale_returns', `select count(*)::int c from public.sale_returns where organization_id=$1 and deleted_at is null`],
  ['sale_returns_amar', `select count(*)::int c from public.sale_returns where organization_id=$1 and deleted_at is null and client_txn_key like 'AMAR-R-%'`],
  ['purchases', `select count(*)::int c from public.purchases where organization_id=$1 and deleted_at is null`],
  ['purchases_amar', `select count(*)::int c from public.purchases where organization_id=$1 and deleted_at is null and client_txn_key like 'AMAR-P-%'`],
  ['financial_transactions', `select count(*)::int c from public.financial_transactions where organization_id=$1 and deleted_at is null`],
  ['product_images', `select count(*)::int c from public.product_images where organization_id=$1 and deleted_at is null`],
  ['sale_return_items', `select count(*)::int c from public.sale_return_items sri join public.sale_returns sr on sr.id=sri.sale_return_id where sri.organization_id=$1 and sri.deleted_at is null and sr.client_txn_key like 'AMAR-R-%'`],
]

const c = new Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
await c.connect()
try {
  const out = { organization_id: org, counts: {} }
  for (const [name, sql] of queries) {
    out.counts[name] = (await c.query(sql, [org])).rows[0].c
  }
  const branchSales = await c.query(
    `select b.code, count(*)::int c
     from public.sales s join public.branches b on b.id=s.branch_id
     where s.organization_id=$1 and s.deleted_at is null and s.client_txn_key like 'AMAR-S-%'
     group by b.code order by b.code`,
    [org],
  )
  out.sales_by_branch = Object.fromEntries(branchSales.rows.map((r) => [r.code, r.c]))
  fs.mkdirSync(`${root}migration/amar-solution/reports`, { recursive: true })
  fs.writeFileSync(
    `${root}migration/amar-solution/validation.json`,
    JSON.stringify(out.counts, null, 2),
  )
  fs.writeFileSync(
    `${root}migration/amar-solution/reports/target-counts-after.json`,
    JSON.stringify(out, null, 2),
  )
  console.log(JSON.stringify(out))
} finally {
  await c.end()
}
