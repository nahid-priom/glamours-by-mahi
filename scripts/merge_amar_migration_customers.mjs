/**
 * Merge customers from amarsolution_migration_data as the FINAL customer master.
 *
 * Source:
 *   amarsolution_migration_data/01_customers_master/all_customers_merged_profiles.csv
 *   amarsolution_migration_data/01_customers_master/all_customers_ledger_transactions.csv
 *
 * Policy: package set is final. Upsert AMAR-C-{contact_id}. Extra AMAR-C → archived
 * (customers_status_check: active|blocked|archived). Never archive AMAR-C-MISSING.
 * Rebuilds customer_ledger from package (signed amount = due impact).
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
const staging = `${root}migration/amar-solution/`
const pack = `${root}amarsolution_migration_data/`
const mapping = JSON.parse(fs.readFileSync(`${staging}BRANCH_MAPPING.json`, 'utf8')).mapping
const HQ = mapping['942'].branch_id
const dryRun = process.argv.includes('--dry-run')
const skipLedger = process.argv.includes('--skip-ledger')

function money(v) {
  const n = Number.parseFloat(String(v ?? '0').replace(/,/g, ''))
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0
}

function parseCsvLine(line) {
  const out = []
  let cur = ''
  let inQ = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (inQ) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"'
        i++
      } else if (ch === '"') inQ = false
      else cur += ch
    } else if (ch === '"') inQ = true
    else if (ch === ',') {
      out.push(cur)
      cur = ''
    } else cur += ch
  }
  out.push(cur)
  return out
}

function readCsv(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
  const lines = text.split(/\r?\n/).filter((l) => l.trim())
  if (!lines.length) return []
  const headers = parseCsvLine(lines[0])
  return lines.slice(1).map((line) => {
    const cols = parseCsvLine(line)
    const row = {}
    headers.forEach((h, i) => {
      row[h] = cols[i] ?? ''
    })
    return row
  })
}

function branchIdFromName(name) {
  const n = String(name || '').toLowerCase()
  if (n.includes('branch 01') || n.includes('bashundhara')) return mapping['969'].branch_id
  if (n.includes('branch 02') || n.includes('jamuna')) return mapping['1150'].branch_id
  if (n.includes('branch 03') || n.includes('gulshan') || n.includes('pink')) return mapping['1530'].branch_id
  if (n.includes('branch 04') || n.includes('mirpur') || n.includes('taj')) return mapping['1893'].branch_id
  return HQ
}

function parseDate(v) {
  const s = String(v || '').trim()
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (m) {
    const d = new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]), 6, 0, 0))
    return Number.isNaN(d.getTime()) ? null : d.toISOString()
  }
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

function mapLedgerType(invoiceType, amount) {
  const t = String(invoiceType || '').trim()
  const abs = Math.abs(amount)
  const debit = amount > 0 ? abs : 0
  const credit = amount < 0 ? abs : 0
  if (t === 'Sale') return { entry_type: 'sale_invoice', debit: amount >= 0 ? abs : 0, credit: amount < 0 ? abs : 0 }
  if (t === 'Sale Payment' || t === 'Sale Due Receive') {
    return { entry_type: 'sale_payment', debit: amount > 0 ? abs : 0, credit: amount <= 0 ? abs : 0 }
  }
  if (t === 'Sale Return') {
    return { entry_type: 'return_credit', debit: amount > 0 ? abs : 0, credit: amount <= 0 ? abs : 0 }
  }
  if (t === 'Sale Return Payment') {
    return { entry_type: 'refund', debit: amount >= 0 ? abs : 0, credit: amount < 0 ? abs : 0 }
  }
  if (t === 'Sale Due Dismiss') {
    return { entry_type: 'adjustment', debit: amount > 0 ? abs : 0, credit: amount <= 0 ? abs : 0 }
  }
  if (t === 'Exchange') return { entry_type: amount >= 0 ? 'sale_invoice' : 'return_credit', debit, credit }
  if (t === 'Initial Due') {
    if (amount > 0) return { entry_type: 'opening', debit: abs, credit: 0 }
    if (amount < 0) return { entry_type: 'opening', debit: 0, credit: abs }
    return { entry_type: 'opening', debit: 0, credit: 0 }
  }
  return null
}

async function insertBatch(client, table, cols, rows, chunk = 300) {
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
    await client.query(`insert into public.${table} (${cols.join(',')}) values ${tuples}`, params)
    n += part.length
  }
  return n
}

const c = new Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
await c.connect()

const stats = {
  dry_run: dryRun,
  skip_ledger: skipLedger,
  source_profiles: 0,
  inserted: 0,
  updated: 0,
  inactivated: 0,
  ledger_superseded: 0,
  ledger_inserted: 0,
  ledger_skipped: 0,
  errors: 0,
}

try {
  console.log('loading profiles…')
  const profiles = readCsv(`${pack}01_customers_master/all_customers_merged_profiles.csv`)
  stats.source_profiles = profiles.length
  const sourceIds = new Set(profiles.map((r) => String(r.contact_id).trim()).filter(Boolean))
  const barcodes = [...sourceIds].map((id) => `AMAR-C-${id}`)

  console.log('loading existing customers…')
  const existing = (
    await c.query(
      `select id, barcode, phone from public.customers
       where organization_id=$1 and deleted_at is null and barcode like 'AMAR-C-%'`,
      [org],
    )
  ).rows
  const byBarcode = new Map(existing.map((r) => [r.barcode, r]))
  const phoneOwner = new Map() // phone -> barcode
  for (const r of existing) {
    // Never let package phones steal the system MISSING party identity
    if (r.barcode === 'AMAR-C-MISSING') continue
    if (r.phone) phoneOwner.set(String(r.phone), r.barcode)
  }

  function claimPhone(desired, barcode, sid) {
    if (!desired) return null
    let p = desired
    if (!phoneOwner.has(p) || phoneOwner.get(p) === barcode) {
      phoneOwner.set(p, barcode)
      return p
    }
    p = `${desired}-${sid}`
    if (!phoneOwner.has(p) || phoneOwner.get(p) === barcode) {
      phoneOwner.set(p, barcode)
      return p
    }
    p = `${desired}-${sid}-x`
    phoneOwner.set(p, barcode)
    return p
  }

  const toInsert = []
  const toUpdate = []

  for (const row of profiles) {
    const sid = String(row.contact_id).trim()
    if (!sid) continue
    const barcode = `AMAR-C-${sid}`
    const branchId = branchIdFromName(row.branch)
    const rawDue = money(row.balance_due ?? row.due)
    const due = rawDue >= 0 ? rawDue : 0
    const advance = rawDue < 0 ? Math.abs(rawDue) : money(row.advance_balance)
    const spent = money(row.total_invoice ?? row.sale_amount)
    const paid = money(row.total_paid ?? row.paid)
    const status = String(row.status) === '0' ? 'blocked' : 'active'
    const phone = claimPhone(String(row.mobile || '').trim() || null, barcode, sid)
    const name = String(row.name || `Customer ${sid}`).trim()
    const email = String(row.email || '').trim() || null
    const address = String(row.address || '').trim() || null
    const district = String(row.area || '').trim() || null
    const notes = `AMAR_MASTER_20261211 source_id=${sid}; uid=${row.uid || ''}; FINAL_CUSTOMER_SET`
    const hit = byBarcode.get(barcode)
    // Never overwrite the system MISSING party from package rows
    if (barcode === 'AMAR-C-MISSING' || hit?.barcode === 'AMAR-C-MISSING') continue
    if (!hit) {
      toInsert.push([org, branchId, name, phone, email, address, district, barcode, due, advance, spent, paid, status, notes])
    } else {
      toUpdate.push([hit.id, branchId, name, phone, email, address, district, due, advance, spent, paid, status, notes])
    }
  }

  console.log(`prepared insert=${toInsert.length} update=${toUpdate.length}`)

  if (!dryRun && toInsert.length) {
    stats.inserted = await insertBatch(
      c,
      'customers',
      [
        'organization_id',
        'branch_id',
        'name',
        'phone',
        'email',
        'address',
        'district',
        'barcode',
        'current_due',
        'current_advance',
        'total_spent',
        'total_paid',
        'status',
        'notes',
      ],
      toInsert,
      200,
    )
    console.log('inserted', stats.inserted)
  } else {
    stats.inserted = toInsert.length
  }

  if (!dryRun && toUpdate.length) {
    stats.updated = 0
    for (let i = 0; i < toUpdate.length; i += 150) {
      const part = toUpdate.slice(i, i + 150)
      const params = [org]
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
        `update public.customers c set
           branch_id = v.branch_id::uuid,
           name = v.name,
           phone = coalesce(nullif(v.phone,''), c.phone),
           email = nullif(v.email,''),
           address = nullif(v.address,''),
           district = nullif(v.district,''),
           current_due = v.due::numeric,
           current_advance = v.advance::numeric,
           total_spent = v.spent::numeric,
           total_paid = v.paid::numeric,
           status = v.status,
           notes = v.notes,
           updated_at = timezone('utc', now())
         from (values ${tuples}) as v(
           id, branch_id, name, phone, email, address, district, due, advance, spent, paid, status, notes
         )
         where c.id = v.id::uuid and c.organization_id = $1`,
        params,
      )
      stats.updated += part.length
      if (stats.updated % 3000 === 0) console.log('updated', stats.updated)
    }
    console.log('updated', stats.updated)
  } else {
    stats.updated = toUpdate.length
  }

  if (!dryRun) {
    const inactive = await c.query(
      `update public.customers
       set status='archived',
           notes = case
             when coalesce(notes,'') like '%EXTRA_NOT_IN_FINAL_CUSTOMER_SET%' then notes
             else trim(both from coalesce(notes,'') || ' EXTRA_NOT_IN_FINAL_CUSTOMER_SET')
           end,
           updated_at=timezone('utc', now())
       where organization_id=$1 and deleted_at is null
         and barcode like 'AMAR-C-%'
         and barcode <> 'AMAR-C-MISSING'
         and phone is distinct from 'AMAR-MISSING-C'
         and not (barcode = any($2::text[]))
         and coalesce(status,'') <> 'archived'
         -- customers_status_check: active|blocked|archived only (never inactive)
         and coalesce(status,'') in ('active','blocked','archived')`,
      [org, barcodes],
    )
    stats.inactivated = inactive.rowCount ?? 0
    // Keep system missing party active for orphan sale FKs (valid status only)
    await c.query(
      `update public.customers
       set status='active',
           name='Missing data in Amar Solutions',
           barcode='AMAR-C-MISSING',
           phone='AMAR-MISSING-C',
           notes = case
             when coalesce(notes,'') like '%MISSING_AMAR_DATA%' then notes
             else trim(both from coalesce(notes,'') || ' MISSING_AMAR_DATA')
           end,
           updated_at=timezone('utc', now())
       where organization_id=$1 and deleted_at is null
         and (barcode='AMAR-C-MISSING' or phone='AMAR-MISSING-C')`,
      [org],
    )
  }

  // Refresh uuid map
  const refreshed = (
    await c.query(
      `select id, barcode from public.customers
       where organization_id=$1 and deleted_at is null and barcode = any($2::text[])`,
      [org, barcodes],
    )
  ).rows
  const uuidBySource = new Map(refreshed.map((r) => [String(r.barcode).replace(/^AMAR-C-/, ''), r.id]))
  const baselineIds = [...uuidBySource.values()]
  console.log('mapped customers', baselineIds.length)

  if (!skipLedger) {
    console.log('loading ledger csv…')
    const txns = readCsv(`${pack}01_customers_master/all_customers_ledger_transactions.csv`)
    console.log('ledger rows', txns.length)

    if (!dryRun && baselineIds.length) {
      const sup = await c.query(
        `update public.customer_ledger
         set deleted_at = timezone('utc', now()),
             notes = case
               when coalesce(notes,'') like '%[superseded by AMAR-MASTER-20261211 ledger]%' then notes
               else coalesce(notes,'') || ' [superseded by AMAR-MASTER-20261211 ledger]'
             end
         where organization_id=$1 and deleted_at is null
           and customer_id = any($2::uuid[])`,
        [org, baselineIds],
      )
      stats.ledger_superseded = sup.rowCount ?? 0
      console.log('superseded ledger', stats.ledger_superseded)
    }

    const insertRows = []
    for (const r of txns) {
      const sid = String(r.contact_id).trim()
      const uuid = uuidBySource.get(sid)
      if (!uuid) {
        stats.ledger_skipped += 1
        continue
      }
      const amount = money(r.amount)
      const mapped = mapLedgerType(r.invoice_type, amount)
      if (!mapped) {
        stats.ledger_skipped += 1
        continue
      }
      const key = `AMAR-MASTER:${sid}:${r.sl}:${r.invoice_type}:${r.invoice_no || ''}:${r.date}:${r.amount}`
      const occurred = parseDate(r.date) || parseDate(r.created_at) || new Date().toISOString()
      insertRows.push([
        org,
        branchIdFromName(r.branch),
        uuid,
        mapped.entry_type,
        mapped.debit,
        mapped.credit,
        0,
        'amar_customer_ledger',
        null,
        key,
        occurred,
      ])
    }

    if (!dryRun && insertRows.length) {
      stats.ledger_inserted = await insertBatch(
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
          'reference_id',
          'notes',
          'occurred_at',
        ],
        insertRows,
        400,
      )
      console.log('ledger inserted', stats.ledger_inserted)

      await c.query(
        `with ordered as (
           select id,
                  sum(debit - credit) over (
                    partition by customer_id
                    order by occurred_at, created_at, id
                    rows between unbounded preceding and current row
                  ) as bal
           from public.customer_ledger
           where organization_id=$1 and deleted_at is null and customer_id = any($2::uuid[])
         )
         update public.customer_ledger cl
         set balance_after = o.bal, updated_at = timezone('utc', now())
         from ordered o where cl.id = o.id`,
        [org, baselineIds],
      )
      try {
        await c.query(`select public._sync_customer_ledger_totals()`)
      } catch {
        /* optional */
      }
    } else {
      stats.ledger_inserted = insertRows.length
    }
  }

  const live = (
    await c.query(
      `select
         count(*) filter (where deleted_at is null and status='active')::int active,
         count(*) filter (where deleted_at is null and status='archived')::int inactive,
         count(*) filter (where deleted_at is null and barcode like 'AMAR-C-%')::int amar,
         count(*) filter (where deleted_at is null and notes like '%FINAL_CUSTOMER_SET%')::int final_tagged,
         coalesce(sum(current_due) filter (where deleted_at is null and status='active'),0)::numeric due_active
       from public.customers where organization_id=$1`,
      [org],
    )
  ).rows[0]

  const ledgerLive = (
    await c.query(
      `select count(*)::int n from public.customer_ledger
       where organization_id=$1 and deleted_at is null and notes like 'AMAR-MASTER:%'`,
      [org],
    )
  ).rows[0]

  const summary = {
    ...stats,
    live,
    ledger_live_master: ledgerLive.n,
    source_due_sum_nonneg: profiles.reduce((s, r) => s + Math.max(0, money(r.balance_due ?? r.due)), 0),
    final_customer_set: sourceIds.size,
  }

  fs.mkdirSync(`${staging}private-reports`, { recursive: true })
  fs.mkdirSync(`${staging}reports`, { recursive: true })
  fs.writeFileSync(
    `${staging}private-reports/customer-master-merge-summary.json`,
    JSON.stringify({ generated_at: new Date().toISOString(), ...summary }, null, 2),
  )
  fs.writeFileSync(`${staging}reports/customer-master-merge.json`, JSON.stringify(summary, null, 2))
  console.log(JSON.stringify(summary, null, 2))
} catch (err) {
  stats.errors += 1
  console.error(err)
  process.exitCode = 1
} finally {
  await c.end()
}
