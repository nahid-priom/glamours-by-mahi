import fs from 'node:fs'
import path from 'node:path'
import pg from 'pg'

const root = process.cwd()

function readDatabaseUrl() {
  for (const file of ['.env.local', '.env']) {
    const envPath = path.join(root, file)
    if (!fs.existsSync(envPath)) continue
    const env = fs.readFileSync(envPath, 'utf8')
    const match = env.match(/^DATABASE_URL=(.+)$/m)
    if (match) return match[1].trim().replace(/^['"]|['"]$/g, '')
  }
  return null
}

const url = readDatabaseUrl()
if (!url) {
  console.error('DATABASE_URL missing — skip DB backfill (code resolve fallback still applies)')
  process.exit(0)
}

const sql = fs.readFileSync(
  path.join(root, 'supabase/migrations/20261215000050_backfill_null_category_slugs.sql'),
  'utf8',
)

const client = new pg.Client({
  connectionString: url,
  ssl: { rejectUnauthorized: false },
})
await client.connect()
try {
  const before = await client.query(`
    SELECT
      (SELECT count(*) FROM public.categories WHERE deleted_at IS NULL AND (slug IS NULL OR btrim(slug) = ''))::int AS cat_null,
      (SELECT count(*) FROM public.subcategories WHERE deleted_at IS NULL AND (slug IS NULL OR btrim(slug) = ''))::int AS sub_null
  `)
  console.log('before', before.rows[0])
  await client.query(sql)
  const after = await client.query(`
    SELECT
      (SELECT count(*) FROM public.categories WHERE deleted_at IS NULL AND (slug IS NULL OR btrim(slug) = ''))::int AS cat_null,
      (SELECT count(*) FROM public.subcategories WHERE deleted_at IS NULL AND (slug IS NULL OR btrim(slug) = ''))::int AS sub_null,
      (SELECT slug FROM public.categories WHERE name = 'AD CUT Churi' AND deleted_at IS NULL LIMIT 1) AS ad_cut_slug
  `)
  console.log('after', after.rows[0])
  console.log('migration applied: 20261215000050_backfill_null_category_slugs')
} finally {
  await client.end()
}
