import fs from 'node:fs'
import path from 'node:path'
import pg from 'pg'

const env = fs.readFileSync(path.join(process.cwd(), '.env'), 'utf8')
const match = env.match(/^DATABASE_URL=(.+)$/m)
if (!match) {
  console.error('DATABASE_URL missing')
  process.exit(1)
}
const url = match[1].trim().replace(/^['"]|['']$/g, '')
const sqlPath = path.join(
  process.cwd(),
  'supabase/migrations/20261215000070_storefront_homepage_smart_selection.sql',
)
const sql = fs.readFileSync(sqlPath, 'utf8')
const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } })
await client.connect()
try {
  await client.query(sql)
  console.log('applied: 20261215000070_storefront_homepage_smart_selection.sql')
} finally {
  await client.end()
}
