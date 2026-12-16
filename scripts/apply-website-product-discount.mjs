/**
 * Apply Website Product Discount migrations to the linked DEV database.
 * Requires DATABASE_URL in .env (session pooler). DEV only — never production.
 */
import fs from 'node:fs'
import path from 'node:path'
import pg from 'pg'

const root = process.cwd()
const env = fs.readFileSync(path.join(root, '.env'), 'utf8')
const match = env.match(/^DATABASE_URL=(.+)$/m)
if (!match) {
  console.error('DATABASE_URL missing in .env — cannot apply migrations.')
  process.exit(1)
}
const url = match[1].trim().replace(/^['"]|['']$/g, '')

const files = [
  'supabase/migrations/20261216000100_website_product_discount.sql',
  'supabase/migrations/20261216000110_website_discount_catalog_and_checkout.sql',
]

const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } })
await client.connect()
try {
  for (const rel of files) {
    const sqlPath = path.join(root, rel)
    const sql = fs.readFileSync(sqlPath, 'utf8')
    console.log('applying', rel, '...')
    await client.query('BEGIN')
    try {
      await client.query(sql)
      await client.query('COMMIT')
      console.log('ok:', rel)
    } catch (err) {
      await client.query('ROLLBACK')
      console.error('failed:', rel)
      throw err
    }
  }

  const checks = await client.query(`
    SELECT
      exists(
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'branch_product_prices'
          AND column_name = 'website_discount_enabled'
      ) AS has_website_discount_col,
      (SELECT proname FROM pg_proc WHERE proname = 'resolve_website_price' LIMIT 1) AS resolve_fn,
      (SELECT proname FROM pg_proc WHERE proname = 'quote_storefront_cart' LIMIT 1) AS quote_fn,
      (SELECT pg_get_functiondef(p.oid) LIKE '%resolve_website_price%'
         FROM pg_proc p
         JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname = 'place_online_order'
        LIMIT 1) AS place_uses_website_price
  `)
  console.log('verify:', checks.rows[0])
} finally {
  await client.end()
}
