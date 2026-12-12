/**
 * Supersede Mode B AMAR-LEDGER cutover lines and rebuild party ledgers
 * from real purchase/sale dates (+ collections/returns when present).
 *
 * Does not mutate current_due. Reconciles ledger net to current_due via adjustment.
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
const mapping = JSON.parse(fs.readFileSync(`${staging}BRANCH_MAPPING.json`, 'utf8')).mapping
const HQ = mapping['942'].branch_id

function money(v) {
  const n = Number.parseFloat(v ?? 0)
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0
}

function readJsonlGz(file) {
  const path = `${staging}${file}`
  if (!fs.existsSync(path)) return []
  return zlib
    .gunzipSync(fs.readFileSync(path))
    .toString('utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
}

function parseFlexibleDate(v) {
  if (!v) return null
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString()
  const s = String(v).trim()
  // DD/MM/YYYY
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (m) {
    const d = new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]), 4, 0, 0))
    return Number.isNaN(d.getTime()) ? null : d.toISOString()
  }
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

async function insertBatch(c, table, cols, rows, chunk = 400) {
  let n = 0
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
    await c.query(`insert into public.${table} (${cols.join(',')}) values ${tuples}`, params)
    n += part.length
  }
  return n
}

async function main() {
  const c = new Client({
    connectionString: env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  })
  await c.connect()
  const report = {
    superseded: {},
    customer_lines: 0,
    supplier_lines: 0,
    returns_dated: 0,
    collections: 0,
    supplier_payments: 0,
  }

  try {
    // 1) Soft-delete Mode B cutover + prior dated rebuild lines
    const s1 = await c.query(
      `update public.supplier_ledger
       set deleted_at = timezone('utc', now()),
           notes = coalesce(notes,'') || ' [superseded dated rebuild]'
       where organization_id=$1 and deleted_at is null
         and (reference_type in ('amar_cutover','amar_reconcile','amar_supplier_payment')
              or notes like 'AMAR-LEDGER:%'
              or notes like 'AMAR-DATED:%')`,
      [org],
    )
    const s2 = await c.query(
      `update public.customer_ledger
       set deleted_at = timezone('utc', now()),
           notes = coalesce(notes,'') || ' [superseded dated rebuild]'
       where organization_id=$1 and deleted_at is null
         and (reference_type in ('amar_cutover','amar_reconcile','amar_collection')
              or notes like 'AMAR-LEDGER:%'
              or notes like 'AMAR-DATED:%')`,
      [org],
    )
    report.superseded = {
      supplier_ledger: s1.rowCount ?? 0,
      customer_ledger: s2.rowCount ?? 0,
    }

    // 2) Fix sale_returns timestamps from returns JSONL return_date
    const returnDateByInvoice = new Map()
    for (const businessId of Object.keys(mapping)) {
      for (const row of readJsonlGz(`returns-${businessId}.jsonl.gz`)) {
        const inv = String(row.invoice_no || row.return_invoice_no || '').trim()
        const at = parseFlexibleDate(row.return_date || row.date)
        if (inv && at) returnDateByInvoice.set(inv, at)
      }
    }
    await c.query(`create temporary table tmp_return_dates (invoice text primary key, occurred_at timestamptz)`)
    const rdRows = [...returnDateByInvoice.entries()]
    for (let i = 0; i < rdRows.length; i += 500) {
      const part = rdRows.slice(i, i + 500)
      const params = []
      const tuples = part
        .map(([inv, at]) => {
          params.push(inv, at)
          return `($${params.length - 1}, $${params.length}::timestamptz)`
        })
        .join(',')
      await c.query(
        `insert into tmp_return_dates (invoice, occurred_at) values ${tuples}
         on conflict (invoice) do update set occurred_at = excluded.occurred_at`,
        params,
      )
    }
    const retUpd = await c.query(
      `update public.sale_returns sr
       set approved_at = t.occurred_at,
           created_at = least(coalesce(sr.created_at, t.occurred_at), t.occurred_at)
       from tmp_return_dates t
       where sr.organization_id = $1 and sr.deleted_at is null
         and (sr.return_no = t.invoice or sr.client_txn_key like '%' || t.invoice || '%')`,
      [org],
    )
    report.returns_dated = retUpd.rowCount ?? 0
    report.return_date_map_size = returnDateByInvoice.size

    // 3) Customer ledger from sales (real completed_at)
    const sales = (
      await c.query(
        `select id, branch_id, customer_id, invoice_no, grand_total, paid_total, due_total,
                completed_at, created_at, client_txn_key
         from public.sales
         where organization_id=$1 and deleted_at is null and status='completed'
           and customer_id is not null
           and client_txn_key like 'AMAR-S-%'`,
        [org],
      )
    ).rows

    const customerRows = []
    const balByCustomer = new Map()
    for (const sale of sales) {
      const occurred =
        parseFlexibleDate(sale.completed_at) ||
        parseFlexibleDate(sale.created_at) ||
        new Date().toISOString()
      const branchId = sale.branch_id || HQ
      const grand = money(sale.grand_total)
      const paid = money(sale.paid_total)
      if (grand > 0) {
        const bal = (balByCustomer.get(sale.customer_id) || 0) + grand
        balByCustomer.set(sale.customer_id, bal)
        customerRows.push([
          org,
          branchId,
          sale.customer_id,
          'sale_invoice',
          grand,
          0,
          bal,
          'sale',
          sale.id,
          `AMAR-DATED:sale_invoice:${sale.client_txn_key || sale.id}`,
          occurred,
        ])
      }
      if (paid > 0) {
        const bal = (balByCustomer.get(sale.customer_id) || 0) - paid
        balByCustomer.set(sale.customer_id, bal)
        // 1 second after invoice for same-day payment ordering
        const payAt = new Date(new Date(occurred).getTime() + 1000).toISOString()
        customerRows.push([
          org,
          branchId,
          sale.customer_id,
          'sale_payment',
          0,
          paid,
          bal,
          'sale',
          sale.id,
          `AMAR-DATED:sale_payment:${sale.client_txn_key || sale.id}`,
          payAt,
        ])
      }
    }

    // Customer collections (standalone due-receive)
    const customersByAmarId = new Map(
      (
        await c.query(
          `select id, barcode, branch_id from public.customers
           where organization_id=$1 and deleted_at is null and barcode like 'AMAR-C-%'`,
          [org],
        )
      ).rows.map((r) => [r.barcode.replace(/^AMAR-C-/, ''), r]),
    )
    for (const row of readJsonlGz('customer-due-receive.jsonl.gz')) {
      const party = customersByAmarId.get(String(row.contact_id))
      if (!party) continue
      const amount = money(row.total_amount)
      if (amount <= 0) continue
      const occurred =
        parseFlexibleDate(row.paying_date) ||
        parseFlexibleDate(row.date) ||
        parseFlexibleDate(row.created_at)
      if (!occurred) continue
      const bal = (balByCustomer.get(party.id) || 0) - amount
      balByCustomer.set(party.id, bal)
      customerRows.push([
        org,
        party.branch_id || HQ,
        party.id,
        'collection',
        0,
        amount,
        bal,
        'amar_collection',
        null,
        `AMAR-DATED:collection:${row.id}`,
        occurred,
      ])
      report.collections += 1
    }

    // Sale return credits with return dates
    const returns = (
      await c.query(
        `select sr.id, sr.branch_id, s.customer_id, sr.total as refund_total, sr.approved_at, sr.created_at,
                sr.client_txn_key, sr.return_no
         from public.sale_returns sr
         join public.sales s on s.id = sr.sale_id
         where sr.organization_id=$1 and sr.deleted_at is null
           and s.customer_id is not null
           and sr.client_txn_key like 'AMAR-R-%'`,
        [org],
      )
    ).rows
    for (const ret of returns) {
      const amount = money(ret.refund_total)
      if (amount <= 0) continue
      const occurred =
        parseFlexibleDate(ret.approved_at) ||
        parseFlexibleDate(ret.created_at) ||
        parseFlexibleDate(returnDateByInvoice.get(ret.return_no))
      if (!occurred) continue
      const bal = (balByCustomer.get(ret.customer_id) || 0) - amount
      balByCustomer.set(ret.customer_id, bal)
      customerRows.push([
        org,
        ret.branch_id || HQ,
        ret.customer_id,
        'return_credit',
        0,
        amount,
        bal,
        'sale_return',
        ret.id,
        `AMAR-DATED:return_credit:${ret.client_txn_key || ret.id}`,
        occurred,
      ])
    }

    // 4) Supplier ledger from purchases
    const purchases = (
      await c.query(
        `select id, branch_id, supplier_id, invoice_no, grand_total, paid_total, due_total,
                completed_at, created_at, client_txn_key
         from public.purchases
         where organization_id=$1 and deleted_at is null and status='completed'
           and client_txn_key like 'AMAR-P-%'`,
        [org],
      )
    ).rows

    const supplierRows = []
    const balBySupplier = new Map()
    for (const p of purchases) {
      const occurred =
        parseFlexibleDate(p.completed_at) ||
        parseFlexibleDate(p.created_at) ||
        new Date().toISOString()
      const branchId = p.branch_id || HQ
      const grand = money(p.grand_total)
      const paid = money(p.paid_total)
      if (grand > 0) {
        const bal = (balBySupplier.get(p.supplier_id) || 0) + grand
        balBySupplier.set(p.supplier_id, bal)
        supplierRows.push([
          org,
          branchId,
          p.supplier_id,
          'purchase_invoice',
          grand,
          0,
          bal,
          'purchase',
          p.id,
          `AMAR-DATED:purchase_invoice:${p.client_txn_key || p.id}`,
          occurred,
        ])
      }
      if (paid > 0) {
        const bal = (balBySupplier.get(p.supplier_id) || 0) - paid
        balBySupplier.set(p.supplier_id, bal)
        const payAt = new Date(new Date(occurred).getTime() + 1000).toISOString()
        supplierRows.push([
          org,
          branchId,
          p.supplier_id,
          'supplier_payment',
          0,
          paid,
          bal,
          'purchase',
          p.id,
          `AMAR-DATED:supplier_payment:${p.client_txn_key || p.id}`,
          payAt,
        ])
      }
    }

    // Standalone supplier due-pay rows
    const suppliersByAmarId = new Map(
      (
        await c.query(
          `select id, barcode, branch_id from public.suppliers
           where organization_id=$1 and deleted_at is null and barcode like 'AMAR-S-%'`,
          [org],
        )
      ).rows.map((r) => [r.barcode.replace(/^AMAR-S-/, ''), r]),
    )
    for (const row of readJsonlGz('supplier-due-pay.jsonl.gz')) {
      const party = suppliersByAmarId.get(String(row.contact_id))
      if (!party) continue
      const amount = money(row.total_amount)
      if (amount <= 0) continue
      const occurred =
        parseFlexibleDate(row.paying_date) ||
        parseFlexibleDate(row.date) ||
        parseFlexibleDate(row.created_at)
      if (!occurred) continue
      const bal = (balBySupplier.get(party.id) || 0) - amount
      balBySupplier.set(party.id, bal)
      supplierRows.push([
        org,
        party.branch_id || HQ,
        party.id,
        'supplier_payment',
        0,
        amount,
        bal,
        'amar_supplier_payment',
        null,
        `AMAR-DATED:supplier_due_pay:${row.id}`,
        occurred,
      ])
      report.supplier_payments += 1
    }

    // 5) Reconcile each party to current_due
    const customers = (
      await c.query(
        `select id, branch_id, current_due from public.customers
         where organization_id=$1 and deleted_at is null`,
        [org],
      )
    ).rows
    for (const party of customers) {
      const led = money(balByCustomer.get(party.id) || 0)
      const target = money(party.current_due)
      const delta = Math.round((target - led) * 100) / 100
      if (Math.abs(delta) < 0.01) continue
      const bal = led + delta
      balByCustomer.set(party.id, bal)
      customerRows.push([
        org,
        party.branch_id || HQ,
        party.id,
        'adjustment',
        delta > 0 ? delta : 0,
        delta < 0 ? Math.abs(delta) : 0,
        bal,
        'amar_reconcile',
        null,
        `AMAR-DATED:customer_reconcile:${party.id}`,
        '2026-12-10T18:00:00+06:00',
      ])
    }

    const suppliers = (
      await c.query(
        `select id, branch_id, current_due from public.suppliers
         where organization_id=$1 and deleted_at is null`,
        [org],
      )
    ).rows
    for (const party of suppliers) {
      const led = money(balBySupplier.get(party.id) || 0)
      const target = money(party.current_due)
      const delta = Math.round((target - led) * 100) / 100
      if (Math.abs(delta) < 0.01) continue
      const bal = led + delta
      balBySupplier.set(party.id, bal)
      supplierRows.push([
        org,
        party.branch_id || HQ,
        party.id,
        'adjustment',
        delta > 0 ? delta : 0,
        delta < 0 ? Math.abs(delta) : 0,
        bal,
        'amar_reconcile',
        null,
        `AMAR-DATED:supplier_reconcile:${party.id}`,
        '2026-12-10T18:00:00+06:00',
      ])
    }

    console.log(
      `inserting customer_ledger=${customerRows.length} supplier_ledger=${supplierRows.length}`,
    )

    const cols = [
      'organization_id',
      'branch_id',
      'PARTY',
      'entry_type',
      'debit',
      'credit',
      'balance_after',
      'reference_type',
      'reference_id',
      'notes',
      'occurred_at',
    ]

    report.customer_lines = await insertBatch(
      c,
      'customer_ledger',
      cols.map((x) => (x === 'PARTY' ? 'customer_id' : x)),
      customerRows,
    )
    report.supplier_lines = await insertBatch(
      c,
      'supplier_ledger',
      cols.map((x) => (x === 'PARTY' ? 'supplier_id' : x)),
      supplierRows,
    )

    // Recompute balance_after in occurred_at order
    await c.query(
      `with ordered as (
         select id, sum(debit-credit) over (
           partition by customer_id order by occurred_at asc, id asc
         ) bal
         from public.customer_ledger
         where organization_id=$1 and deleted_at is null
       )
       update public.customer_ledger cl set balance_after=o.bal from ordered o where cl.id=o.id`,
      [org],
    )
    await c.query(
      `with ordered as (
         select id, sum(debit-credit) over (
           partition by supplier_id order by occurred_at asc, id asc
         ) bal
         from public.supplier_ledger
         where organization_id=$1 and deleted_at is null
       )
       update public.supplier_ledger sl set balance_after=o.bal from ordered o where sl.id=o.id`,
      [org],
    )

    try {
      await c.query(`select public._sync_customer_ledger_totals()`)
      await c.query(`select public._sync_supplier_ledger_totals()`)
    } catch {
      /* optional */
    }

    const verify = await c.query(
      `
      select
        (select count(*) from customer_ledger where organization_id=$1 and deleted_at is null) as customer_lines,
        (select count(*) from supplier_ledger where organization_id=$1 and deleted_at is null) as supplier_lines,
        (select min(occurred_at) from customer_ledger where organization_id=$1 and deleted_at is null) as cust_min_date,
        (select max(occurred_at) from customer_ledger where organization_id=$1 and deleted_at is null) as cust_max_date,
        (select min(occurred_at) from supplier_ledger where organization_id=$1 and deleted_at is null) as supp_min_date,
        (select max(occurred_at) from supplier_ledger where organization_id=$1 and deleted_at is null) as supp_max_date,
        (select coalesce(sum(current_due),0) from customers where organization_id=$1 and deleted_at is null) as customer_due,
        (select coalesce(sum(debit-credit),0) from customer_ledger where organization_id=$1 and deleted_at is null) as customer_ledger_bal,
        (select coalesce(sum(current_due),0) from suppliers where organization_id=$1 and deleted_at is null) as supplier_due,
        (select coalesce(sum(debit-credit),0) from supplier_ledger where organization_id=$1 and deleted_at is null) as supplier_ledger_bal
      `,
      [org],
    )
    report.verify = verify.rows[0]

    const sample = await c.query(
      `
      select s.name, s.current_due,
             coalesce(sum(sl.debit) filter (where sl.entry_type in ('purchase_invoice','purchase_due')),0) as purchases,
             coalesce(sum(sl.credit) filter (where sl.entry_type in ('supplier_payment','purchase_payment','payment')),0) as payments,
             min(sl.occurred_at) as first_at, max(sl.occurred_at) as last_at
      from public.suppliers s
      left join public.supplier_ledger sl on sl.supplier_id=s.id and sl.deleted_at is null
      where s.organization_id=$1 and s.barcode='AMAR-S-217738'
      group by s.id
      `,
      [org],
    )
    report.sample_impordise = sample.rows[0] ?? null

    fs.mkdirSync(`${staging}reports`, { recursive: true })
    fs.writeFileSync(
      `${staging}reports/party-ledger-dated-import.json`,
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
