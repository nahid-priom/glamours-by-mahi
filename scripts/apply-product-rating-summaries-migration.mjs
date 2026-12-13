import fs from 'node:fs'
import path from 'node:path'
import pg from 'pg'

const env = fs.readFileSync(path.join(process.cwd(), '.env'), 'utf8')
const match = env.match(/^DATABASE_URL=(.+)$/m)
if (!match) process.exit(1)
const url = match[1].trim().replace(/^['"]|['"]$/g, '')
const sql = fs.readFileSync(
  path.join(process.cwd(), 'supabase/migrations/20261213000022_product_rating_summaries.sql'),
  'utf8',
)
const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } })
await client.connect()
try {
  await client.query(sql)
  console.log('migration applied: product_rating_summaries')
} finally {
  await client.end()
}