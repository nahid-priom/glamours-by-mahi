/**
 * Backfill migration_id_map for bulk Amar sales (AMAR-S-*) that lack map rows.
 * Bulk SQL upsert; scopes original/unmapped sales as source_scope=global.
 */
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

const c = new Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
await c.connect()
try {
  const before = (
    await c.query(
      `select count(*)::int c from public.migration_id_map
       where organization_id=$1 and source_system='amar_solution' and entity_type='sale'`,
      [org],
    )
  ).rows[0].c

  const result = await c.query(
    `with candidates as (
       select s.id as target_id,
              regexp_replace(s.client_txn_key, '^AMAR-S-', '') as source_record_id
       from public.sales s
       where s.organization_id=$1
         and s.deleted_at is null
         and s.client_txn_key like 'AMAR-S-%'
         and not exists (
           select 1 from public.migration_id_map m
           where m.organization_id=$1
             and m.source_system='amar_solution'
             and m.entity_type='sale'
             and m.source_record_id = regexp_replace(s.client_txn_key, '^AMAR-S-', '')
         )
     )
     insert into public.migration_id_map (
       organization_id, source_system, entity_type, source_scope, source_record_id, target_table, target_id
     )
     select $1, 'amar_solution', 'sale', 'global', source_record_id, 'sales', target_id
     from candidates
     on conflict (organization_id, source_system, entity_type, source_scope, source_record_id)
     do update set target_id=excluded.target_id, updated_at=timezone('utc', now())`,
    [org],
  )

  const after = (
    await c.query(
      `select count(*)::int c from public.migration_id_map
       where organization_id=$1 and source_system='amar_solution' and entity_type='sale'`,
      [org],
    )
  ).rows[0].c

  const out = {
    sales_mapped_before: before,
    sales_mapped_after: after,
    rows_affected: result.rowCount,
  }
  fs.mkdirSync(`${root}migration/amar-solution/reports`, { recursive: true })
  fs.writeFileSync(
    `${root}migration/amar-solution/reports/sale-id-map-backfill.json`,
    JSON.stringify(out, null, 2),
  )
  console.log(JSON.stringify(out))
} finally {
  await c.end()
}
