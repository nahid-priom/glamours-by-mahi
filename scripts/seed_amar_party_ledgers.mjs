/**
 * Mode B party ledger seed from AmarSolution master totals.
 * Creates purchase/sale + payment (+ return/adjustment) ledger lines so
 * supplier/customer ledger statements show Opening / Purchases / Payments / Closing.
 *
 * Does NOT change current_due (already seeded on masters).
 * Idempotent via notes key AMAR-LEDGER:{party}:{sourceId}:{entryType}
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
const PURCHASE_AT = '2026-11-13T10:00:00+06:00'
const PAYMENT_AT = '2026-11-14T10:00:00+06:00'
const RETURN_AT = '2026-11-15T10:00:00+06:00'
const ADJUST_AT = '2026-11-16T10:00:00+06:00'

function money(v) {
  const n = Number.parseFloat(v ?? 0)
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0
}

function readJsonlGz(file) {
  return zlib
    .gunzipSync(fs.readFileSync(`${staging}${file}`))
    .toString('utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
}

async function insertBatch(c, table, cols, rows, chunk = 500) {
  let inserted = 0
  for (let i = 0; i < rows.length; i += chunk) {
    const part = rows.slice(i, i + chunk)
    const params = []
    const tuples = part
      .map((row) => {
        const marks = row.map((v) => {
          params.push(v)
          return `$${params.length}`
        })
        return `(${marks.join(',')})`
      })
      .join(',')
    await c.query(
      `insert into public.${table} (${cols.join(',')}) values ${tuples}`,
      params,
    )
    inserted += part.length
  }
  return inserted
}

async function main() {
  const c = new Client({
    connectionString: env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  })
  await c.connect()

  const report = {
    suppliers: { parties: 0, lines: 0, skipped_existing: 0 },
    customers: { parties: 0, lines: 0, skipped_existing: 0 },
  }

  try {
    const hq = (
      await c.query(
        `select id from public.branches
         where organization_id=$1 and deleted_at is null and is_active=true
         order by is_central desc, name
         limit 1`,
        [org],
      )
    ).rows[0]?.id
    if (!hq) throw new Error('No active Amar branch found')

    const existingSupplierNotes = new Set(
      (
        await c.query(
          `select notes from public.supplier_ledger
           where organization_id=$1 and deleted_at is null
             and notes like 'AMAR-LEDGER:%'`,
          [org],
        )
      ).rows.map((r) => r.notes),
    )
    const existingCustomerNotes = new Set(
      (
        await c.query(
          `select notes from public.customer_ledger
           where organization_id=$1 and deleted_at is null
             and notes like 'AMAR-LEDGER:%'`,
          [org],
        )
      ).rows.map((r) => r.notes),
    )

    const suppliersByBarcode = new Map(
      (
        await c.query(
          `select id, branch_id, barcode, current_due
           from public.suppliers
           where organization_id=$1 and deleted_at is null and barcode like 'AMAR-S-%'`,
          [org],
        )
      ).rows.map((r) => [r.barcode, r]),
    )

    const customersByBarcode = new Map(
      (
        await c.query(
          `select id, branch_id, barcode, current_due
           from public.customers
           where organization_id=$1 and deleted_at is null and barcode like 'AMAR-C-%'`,
          [org],
        )
      ).rows.map((r) => [r.barcode, r]),
    )

    const supplierRows = []
    for (const src of readJsonlGz('suppliers.jsonl.gz')) {
      const party = suppliersByBarcode.get(`AMAR-S-${src.id}`)
      if (!party) continue

      const purchase = money(src.purchase_amount)
      const paid = money(src.purchase_paid_amount)
      const returned = money(src.purchase_return_amount)
      const targetDue = money(party.current_due) || money(src.total_due_amount ?? src.purchase_due_amount)
      if (purchase <= 0 && paid <= 0 && returned <= 0 && targetDue <= 0) continue

      report.suppliers.parties += 1
      let balance = 0
      const branchId = party.branch_id || hq

      const push = (entryType, debit, credit, occurredAt, suffix) => {
        if (debit <= 0 && credit <= 0) return
        const noteKey = `AMAR-LEDGER:supplier:${src.id}:${suffix}`
        if (existingSupplierNotes.has(noteKey)) {
          report.suppliers.skipped_existing += 1
          balance += debit - credit
          return
        }
        balance += debit - credit
        existingSupplierNotes.add(noteKey)
        supplierRows.push([
          org,
          branchId,
          party.id,
          entryType,
          debit,
          credit,
          balance,
          'amar_cutover',
          noteKey,
          occurredAt,
        ])
      }

      push('purchase_invoice', purchase, 0, PURCHASE_AT, 'purchase_invoice')
      push('supplier_payment', 0, paid, PAYMENT_AT, 'supplier_payment')
      push('return_credit', 0, returned, RETURN_AT, 'return_credit')

      const delta = Math.round((targetDue - balance) * 100) / 100
      if (Math.abs(delta) >= 0.01) {
        push(
          'adjustment',
          delta > 0 ? delta : 0,
          delta < 0 ? Math.abs(delta) : 0,
          ADJUST_AT,
          'adjustment',
        )
      }
    }

    const customerRows = []
    for (const src of readJsonlGz('customers.jsonl.gz')) {
      const party = customersByBarcode.get(`AMAR-C-${src.id}`)
      if (!party) continue

      const sale = money(src.sale_amount)
      const paid = money(src.sale_paid_amount)
      const returned = money(src.sale_return_amount)
      const targetDue = money(party.current_due) || money(src.total_due_amount ?? src.sale_due_amount)
      if (sale <= 0 && paid <= 0 && returned <= 0 && targetDue <= 0) continue

      report.customers.parties += 1
      let balance = 0
      const branchId = party.branch_id || hq

      const push = (entryType, debit, credit, occurredAt, suffix) => {
        if (debit <= 0 && credit <= 0) return
        const noteKey = `AMAR-LEDGER:customer:${src.id}:${suffix}`
        if (existingCustomerNotes.has(noteKey)) {
          report.customers.skipped_existing += 1
          balance += debit - credit
          return
        }
        balance += debit - credit
        existingCustomerNotes.add(noteKey)
        customerRows.push([
          org,
          branchId,
          party.id,
          entryType,
          debit,
          credit,
          balance,
          'amar_cutover',
          noteKey,
          occurredAt,
        ])
      }

      push('sale_invoice', sale, 0, PURCHASE_AT, 'sale_invoice')
      push('collection', 0, paid, PAYMENT_AT, 'collection')
      push('return_credit', 0, returned, RETURN_AT, 'return_credit')

      const delta = Math.round((targetDue - balance) * 100) / 100
      if (Math.abs(delta) >= 0.01) {
        push(
          'adjustment',
          delta > 0 ? delta : 0,
          delta < 0 ? Math.abs(delta) : 0,
          ADJUST_AT,
          'adjustment',
        )
      }
    }

    console.log(
      `inserting supplier_ledger=${supplierRows.length} customer_ledger=${customerRows.length}`,
    )

    report.suppliers.lines = await insertBatch(
      c,
      'supplier_ledger',
      [
        'organization_id',
        'branch_id',
        'supplier_id',
        'entry_type',
        'debit',
        'credit',
        'balance_after',
        'reference_type',
        'notes',
        'occurred_at',
      ],
      supplierRows,
    )

    report.customers.lines = await insertBatch(
      c,
      'customer_ledger',
      [
        'organization_id',
        'branch_id',
        'customer_id',
        'entry_type',
        'debit',
        'credit',
        'balance_after',
        'reference_type',
        'notes',
        'occurred_at',
      ],
      customerRows,
    )

    await c.query(
      `
      with ordered as (
        select id,
               sum(debit - credit) over (
                 partition by supplier_id
                 order by occurred_at asc, id asc
                 rows between unbounded preceding and current row
               ) as bal
        from public.supplier_ledger
        where organization_id=$1 and deleted_at is null
      )
      update public.supplier_ledger sl
      set balance_after = o.bal
      from ordered o
      where sl.id = o.id
    `,
      [org],
    )

    await c.query(
      `
      with ordered as (
        select id,
               sum(debit - credit) over (
                 partition by customer_id
                 order by occurred_at asc, id asc
                 rows between unbounded preceding and current row
               ) as bal
        from public.customer_ledger
        where organization_id=$1 and deleted_at is null
      )
      update public.customer_ledger cl
      set balance_after = o.bal
      from ordered o
      where cl.id = o.id
    `,
      [org],
    )

    try {
      await c.query(`select public._sync_supplier_ledger_totals()`)
      await c.query(`select public._sync_customer_ledger_totals()`)
    } catch {
      /* optional */
    }

    const verify = await c.query(
      `
      select
        (select count(*) from supplier_ledger where organization_id=$1 and deleted_at is null) as supplier_lines,
        (select count(*) from customer_ledger where organization_id=$1 and deleted_at is null) as customer_lines,
        (select coalesce(sum(current_due),0) from suppliers where organization_id=$1 and deleted_at is null) as supplier_due,
        (select coalesce(sum(debit-credit),0) from supplier_ledger where organization_id=$1 and deleted_at is null) as supplier_ledger_bal,
        (select coalesce(sum(current_due),0) from customers where organization_id=$1 and deleted_at is null) as customer_due,
        (select coalesce(sum(debit-credit),0) from customer_ledger where organization_id=$1 and deleted_at is null) as customer_ledger_bal
      `,
      [org],
    )
    report.verify = verify.rows[0]

    // Sample one supplier statement-like totals
    const sample = await c.query(
      `
      select s.name, s.current_due,
             coalesce(sum(sl.debit) filter (where sl.entry_type in ('purchase_invoice','purchase_due')),0) as purchases,
             coalesce(sum(sl.credit) filter (where sl.entry_type in ('supplier_payment','purchase_payment','payment')),0) as payments,
             coalesce(sum(sl.debit-sl.credit),0) as ledger_bal
      from public.suppliers s
      left join public.supplier_ledger sl on sl.supplier_id=s.id and sl.deleted_at is null
      where s.organization_id=$1 and s.deleted_at is null and s.barcode='AMAR-S-217738'
      group by s.id
      `,
      [org],
    )
    report.sample_impordise = sample.rows[0] ?? null

    fs.mkdirSync(`${staging}reports`, { recursive: true })
    fs.writeFileSync(
      `${staging}reports/party-ledger-import.json`,
      JSON.stringify(report, null, 2),
    )
    console.log(JSON.stringify(report, null, 2))
  } finally {
    await c.end()
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
