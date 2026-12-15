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
const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } })
await client.connect()
try {
  const sales = await client.query(`
    SELECT count(*)::int AS total,
           count(*) FILTER (WHERE status = 'completed' AND deleted_at IS NULL)::int AS completed,
           count(*) FILTER (
             WHERE status = 'completed' AND deleted_at IS NULL
               AND completed_at >= (timezone('utc', now()) - interval '30 days')
           )::int AS completed_30d,
           count(*) FILTER (
             WHERE status = 'completed' AND deleted_at IS NULL
               AND completed_at >= (timezone('utc', now()) - interval '7 days')
           )::int AS completed_7d
    FROM public.sales
  `)
  console.log('sales', sales.rows[0])

  const channels = await client.query(`
    SELECT coalesce(channel, '?') AS channel,
           coalesce(order_source, '?') AS order_source,
           count(*)::int AS n
    FROM public.sales
    WHERE status = 'completed' AND deleted_at IS NULL
    GROUP BY 1, 2
    ORDER BY n DESC
    LIMIT 20
  `)
  console.log('channels', channels.rows)

  const returns = await client.query(`
    SELECT count(*)::int AS returns,
           (SELECT count(*)::int FROM public.sale_return_items WHERE deleted_at IS NULL) AS return_items
    FROM public.sale_returns
    WHERE deleted_at IS NULL
  `)
  console.log('returns', returns.rows[0])

  const top = await client.query(`
    SELECT p.name, sum(si.qty)::numeric AS qty
    FROM public.sale_items si
    JOIN public.sales s ON s.id = si.sale_id
    JOIN public.product_variants pv ON pv.id = si.variant_id
    JOIN public.products p ON p.id = pv.product_id
    WHERE s.status = 'completed' AND s.deleted_at IS NULL AND si.deleted_at IS NULL
      AND s.completed_at >= (timezone('utc', now()) - interval '30 days')
    GROUP BY p.id, p.name
    ORDER BY qty DESC
    LIMIT 10
  `)
  console.log('top 30d gross', top.rows)

  const pub = await client.query(`
    SELECT
      count(*) FILTER (WHERE published_at IS NOT NULL)::int AS with_pub,
      count(*) FILTER (
        WHERE published_at >= (timezone('utc', now()) - interval '30 days')
      )::int AS pub_30d,
      count(*) FILTER (
        WHERE published_at >= (timezone('utc', now()) - interval '7 days')
      )::int AS pub_7d,
      min(published_at) AS oldest_pub,
      max(published_at) AS newest_pub
    FROM public.products
    WHERE deleted_at IS NULL AND is_active = true
  `)
  console.log('publication', pub.rows[0])
} finally {
  await client.end()
}
