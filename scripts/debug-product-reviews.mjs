import fs from 'node:fs'
import path from 'node:path'
import pg from 'pg'

const env = fs.readFileSync(path.join(process.cwd(), '.env'), 'utf8')
const match = env.match(/^DATABASE_URL=(.+)$/m)
if (!match) {
  console.error('DATABASE_URL missing')
  process.exit(1)
}
const url = match[1].trim().replace(/^['"]|['"]$/g, '')
const client = new pg.Client({
  connectionString: url,
  ssl: { rejectUnauthorized: false },
})
await client.connect()

try {
  const tbl = await client.query(
    `select to_regclass('public.product_reviews') as tbl`,
  )
  console.log('table:', tbl.rows[0])

  const cnt = await client.query(
    `select count(*)::int as n from public.product_reviews`,
  )
  console.log('row_count:', cnt.rows[0].n)

  const fns = await client.query(
    `select proname from pg_proc where proname in ('submit_product_review','list_product_reviews_public') order by 1`,
  )
  console.log(
    'functions:',
    fns.rows.map((r) => r.proname),
  )

  const grants = await client.query(`
    select grantee, privilege_type
    from information_schema.routine_privileges
    where routine_schema = 'public'
      and routine_name = 'submit_product_review'
  `)
  console.log('submit grants:', grants.rows)

  const product = await client.query(`
    select id, organization_id, name, is_active
    from public.products
    where deleted_at is null and is_active = true
    limit 1
  `)
  console.log('sample_product:', product.rows[0] ?? null)

  if (product.rows[0]) {
    try {
      const submitted = await client.query(
        `select public.submit_product_review($1, 5, $2, $3, $4, null) as out`,
        [product.rows[0].id, 'Debug User', 'Debug body', 'Debug title'],
      )
      console.log('submit_result:', submitted.rows[0].out)
    } catch (err) {
      console.error('submit_error:', err.message)
    }
  }

  const rows = await client.query(`
    select id, product_id, rating, reviewer_name, is_published, created_at
    from public.product_reviews
    order by created_at desc
    limit 5
  `)
  console.log('latest_rows:', rows.rows)

  await client.query(`notify pgrst, 'reload schema'`)
  console.log('schema_reload_notified')
} finally {
  await client.end()
}
