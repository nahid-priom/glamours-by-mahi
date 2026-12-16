import fs from 'node:fs'
import path from 'node:path'
import pg from 'pg'

const env = fs.readFileSync(path.join(process.cwd(), '.env'), 'utf8')
const match = env.match(/^DATABASE_URL=(.+)$/m)
const url = match[1].trim().replace(/^['"]|['']$/g, '')
const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } })
await client.connect()
try {
  const idx = await client.query(`
    SELECT indexname, indexdef
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename IN ('sales', 'sale_items', 'sale_returns', 'sale_return_items', 'products')
      AND (
        indexdef ILIKE '%completed_at%'
        OR indexdef ILIKE '%published_at%'
        OR indexdef ILIKE '%status%'
        OR indexname ILIKE '%sale%'
        OR indexname ILIKE '%publish%'
      )
    ORDER BY tablename, indexname
  `)
  console.log(idx.rows)

  // Duplicate channel check: same invoice_no across channels
  const dup = await client.query(`
    SELECT invoice_no, count(*)::int AS n, array_agg(DISTINCT channel) AS channels
    FROM public.sales
    WHERE deleted_at IS NULL AND status = 'completed' AND invoice_no IS NOT NULL
    GROUP BY invoice_no
    HAVING count(*) > 1
    LIMIT 10
  `)
  console.log('duplicate invoices', dup.rows)

  const ecom = await client.query(`
    SELECT id, invoice_no, channel, order_source, completed_at
    FROM public.sales
    WHERE deleted_at IS NULL
      AND (lower(coalesce(channel,'')) IN ('ecommerce','online','moderator')
           OR lower(coalesce(order_source,'')) IN ('ecommerce','online','moderator'))
    ORDER BY completed_at DESC NULLS LAST
    LIMIT 15
  `)
  console.log('ecommerce-ish sales', ecom.rows)
} finally {
  await client.end()
}
