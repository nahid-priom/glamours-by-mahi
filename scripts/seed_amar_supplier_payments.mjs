/**
 * Seed Amar standalone supplier due-pay rows into supplier_ledger.
 * Prefer `seed_amar_dated_ledgers.mjs` for full rebuild; this script is
 * idempotent for AMAR-SP-* notes only (sparse due-pay export).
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
    const suppliers = new Map(
      (
        await c.query(
          `select id, barcode, branch_id from public.suppliers
           where organization_id=$1 and deleted_at is null and barcode like 'AMAR-S-%'`,
          [org],
        )
      ).rows.map((r) => [r.barcode.replace(/^AMAR-S-/, ''), r]),
    )
    const existing = new Set(
      (
        await c.query(
          `select notes from public.supplier_ledger
           where organization_id=$1 and deleted_at is null and notes like 'AMAR-SP:%'`,
          [org],
        )
      ).rows.map((r) => r.notes),
    )

    let inserted = 0
    let skipped = 0
    for (const row of readJsonlGz('supplier-due-pay.jsonl.gz')) {
      const note = `AMAR-SP:${row.id}`
      if (existing.has(note)) {
        skipped += 1
        continue
      }
      const party = suppliers.get(String(row.contact_id))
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
              `select coalesce(sum(debit-credit),0) as bal from public.supplier_ledger
               where supplier_id=$1 and deleted_at is null`,
              [party.id],
            )
          ).rows[0]?.bal ?? 0,
        ) - amount
      await c.query(
        `insert into public.supplier_ledger
         (organization_id, branch_id, supplier_id, entry_type, debit, credit, balance_after,
          reference_type, notes, occurred_at)
         values ($1,$2,$3,'supplier_payment',0,$4,$5,'amar_supplier_payment',$6,$7::timestamptz)`,
        [org, party.branch_id || HQ, party.id, amount, bal, note, occurred],
      )
      inserted += 1
    }
    console.log(JSON.stringify({ inserted, skipped, source: 'supplier-due-pay' }, null, 2))
  } finally {
    await c.end()
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
