import fs from 'node:fs'
import path from 'node:path'
import pg from 'pg'

const root = process.cwd()
const envPath = path.join(root, '.env')
const env = fs.readFileSync(envPath, 'utf8')
const match = env.match(/^DATABASE_URL=(.+)$/m)
if (!match) {
  console.error('DATABASE_URL missing')
  process.exit(1)
}
const url = match[1].trim().replace(/^['"]|['"]$/g, '')
const sql = fs.readFileSync(
  path.join(root, 'supabase/migrations/20261213000021_product_reviews.sql'),
  'utf8',
)

const client = new pg.Client({
  connectionString: url,
  ssl: { rejectUnauthorized: false },
})
await client.connect()
try {
  await client.query(sql)
  console.log('migration applied: product_reviews')
} finally {
  await client.end()
}
