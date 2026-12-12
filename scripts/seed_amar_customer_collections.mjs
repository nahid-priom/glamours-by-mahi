/**
 * Seed Amar standalone customer collections into customer_ledger.
 * Prefer `seed_amar_dated_ledgers.mjs` for full rebuild; this script is
 * idempotent for AMAR-COL-* notes only (sparse due-receive export).
 */
import fs from 'node:fs'
import zlib from 'node:zlib'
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
const staging = `${root}migration/amar-solution/`
const HQ = JSON.parse(fs.readFileSync(`${staging}BRANCH_MAPPING.json`, 'utf8')).mapping['942']
  .branch_id

function money(v) {
  const n = Number.parseFloat(v ?? 0)
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0
}

function readJsonlGz(file) {
  const path = `${staging}${file}`
  if (!fs.existsSync(path) || fs.statSync(path).size < 40) return []
  return zlib
    .gunzipSync(fs.readFileSync(path))
    .toString('utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
}

async function main() {
  const c = new Client({
    connectionString: env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  })
  await c.connect()
  try {
    const customers = new Map(
      (
        await c.query(
          `select id, barcode, branch_id, current_due from public.customers
           where organization_id=$1 and deleted_at is null and barcode like 'AMAR-C-%'`,
          [org],
        )
      ).rows.map((r) => [r.barcode.replace(/^AMAR-C-/, ''), r]),
    )
    const existing = new Set(
      (
        await c.query(
          `select notes from public.customer_ledger
           where organization_id=$1 and deleted_at is null and notes like 'AMAR-COL:%'`,
          [org],
        )
      ).rows.map((r) => r.notes),
    )

    let inserted = 0
    let skipped = 0
    for (const row of readJsonlGz('customer-due-receive.jsonl.gz')) {
      const note = `AMAR-COL:${row.id}`
      if (existing.has(note)) {
        skipped += 1
        continue
      }
      const party = customers.get(String(row.contact_id))
      const amount = money(row.total_amount)
      if (!party || amount <= 0) {
        skipped += 1
        continue
      }
      const occurred = row.paying_date || row.date || row.created_at
      const bal =
        Number(
          (
            await c.query(
              `select coalesce(sum(debit-credit),0) as bal from public.customer_ledger
               where customer_id=$1 and deleted_at is null`,
              [party.id],
            )
          ).rows[0]?.bal ?? 0,
        ) - amount
      await c.query(
        `insert into public.customer_ledger
         (organization_id, branch_id, customer_id, entry_type, debit, credit, balance_after,
          reference_type, notes, occurred_at)
         values ($1,$2,$3,'collection',0,$4,$5,'amar_collection',$6,$7::timestamptz)`,
        [org, party.branch_id || HQ, party.id, amount, bal, note, occurred],
      )
      inserted += 1
    }
    console.log(JSON.stringify({ inserted, skipped, source: 'customer-due-receive' }, null, 2))
  } finally {
    await c.end()
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
