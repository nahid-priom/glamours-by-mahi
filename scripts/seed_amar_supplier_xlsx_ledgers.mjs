/**
 * Import exact 151 Amar supplier XLSX ledgers from HOLD package into supplier_ledger.
 * Source: MAHI_ERP_151_LEDGERS_45_SUMMARIES_HOLD(1)/02_report_and_audit/supplier_ledger_transactions.csv
 *
 * - Supersedes prior AMAR-DATED / AMAR-LEDGER / AMAR-XLSX lines for the 151 suppliers
 * - Inserts verbatim Purchase / Purchase Payment / Opening / Return / Dismiss rows
 * - Syncs suppliers.current_due to source balance_due (manifest)
 * - Reconciles ledger vs purchase headers vs payments vs purchase-item stock qty
 * - Mode B: no FT/cashbook invent; no stock_ledger replay
 *
 * Idempotent via notes key AMAR-XLSX:{supplierId}:{sourceSl}:{type}:{invoice}:{date}:{amount}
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
const hold = `${root}MAHI_ERP_151_LEDGERS_45_SUMMARIES_HOLD(1)/`
const branchIds = JSON.parse(fs.readFileSync(`${staging}BRANCH_MAPPING.json`, 'utf8')).mapping
const HQ = branchIds['942'].branch_id
const dryRun = process.argv.includes('--dry-run')

function money(v) {
  const n = Number.parseFloat(String(v ?? '0').replace(/,/g, ''))
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0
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

function mapType(srcType, amount) {
  const t = String(srcType || '').trim()
  const abs = Math.abs(amount)
  // Amar Amount sign = due impact: + increases payable (debit), − decreases payable (credit).
  // Keep debit/credit >= 0 for supplier_ledger checks. Payments are normally negative in source.
  if (t === 'Purchase') {
    if (amount >= 0) return { entry_type: 'purchase_invoice', debit: abs, credit: 0 }
    return { entry_type: 'return_credit', debit: 0, credit: abs }
  }
  if (t === 'Purchase Payment') {
    if (amount <= 0) return { entry_type: 'purchase_payment', debit: 0, credit: abs }
    return { entry_type: 'purchase_payment', debit: abs, credit: 0 } // reverse / clawback
  }
  if (t === 'Due Payment') {
    if (amount <= 0) return { entry_type: 'payment', debit: 0, credit: abs }
    return { entry_type: 'payment', debit: abs, credit: 0 }
  }
  if (t === 'Due Dismiss') {
    if (amount <= 0) return { entry_type: 'adjustment', debit: 0, credit: abs }
    return { entry_type: 'adjustment', debit: abs, credit: 0 }
  }
  if (t === 'Purchase Return') {
    if (amount <= 0) return { entry_type: 'return_credit', debit: 0, credit: abs }
    return { entry_type: 'return_credit', debit: 0, credit: abs }
  }
  if (t === 'Initial Due') {
    if (amount > 0) return { entry_type: 'opening', debit: abs, credit: 0 }
    if (amount < 0) return { entry_type: 'opening', debit: 0, credit: abs }
    return { entry_type: 'opening', debit: 0, credit: 0 }
  }
  return null
}

function branchIdFromName(name) {
  const n = String(name || '').toLowerCase()
  if (n.includes('branch 01') || n.includes('bashundhara')) return branchIds['969'].branch_id
  if (n.includes('branch 02') || n.includes('jamuna')) return branchIds['1150'].branch_id
  if (n.includes('branch 03') || n.includes('gulshan') || n.includes('pink')) return branchIds['1530'].branch_id
  if (n.includes('branch 04') || n.includes('mirpur') || n.includes('taj')) return branchIds['1893'].branch_id
  return HQ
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

function noteKey(r) {
  return `AMAR-XLSX:${r.supplier_id}:${r.source_sl}:${r.type}:${r.invoice_no || ''}:${r.date}:${r.amount}`
}

const c = new Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
await c.connect()

const stats = {
  dry_run: dryRun,
  baseline_suppliers: 0,
  missing_suppliers_created: 0,
  superseded_lines: 0,
  inserted_lines: 0,
  idempotent_lines: 0,
  skipped_unknown_type: 0,
  skipped_zero_both: 0,
  due_synced: 0,
  errors: 0,
}

try {
  const manifest = readCsv(`${hold}02_report_and_audit/ledger_manifest.csv`)
  const txns = readCsv(`${hold}02_report_and_audit/supplier_ledger_transactions.csv`)
  const reconSrc = readCsv(`${hold}02_report_and_audit/reconciliation_report.csv`)
  stats.baseline_suppliers = manifest.length
  if (manifest.length !== 151) {
    throw new Error(`Expected 151 manifest suppliers, got ${manifest.length}`)
  }

  // Ensure suppliers exist
  const existing = new Map(
    (
      await c.query(
        `select id, barcode, name, current_due from public.suppliers
         where organization_id=$1 and deleted_at is null and barcode like 'AMAR-S-%'`,
        [org],
      )
    ).rows.map((r) => [r.barcode.replace(/^AMAR-S-/, ''), r]),
  )

  const supplierUuid = new Map()
  for (const row of manifest) {
    const sid = String(row.supplier_id)
    let s = existing.get(sid)
    if (!s) {
      if (dryRun) {
        stats.missing_suppliers_created += 1
        continue
      }
      const ins = await c.query(
        `insert into public.suppliers (
           organization_id, branch_id, name, phone, barcode, notes, current_due, is_active
         ) values ($1,$2,$3,$4,$5,$6,$7,true)
         returning id, barcode, name, current_due`,
        [
          org,
          HQ,
          String(row.name).slice(0, 200),
          row.phone ? String(row.phone).slice(0, 32) : null,
          `AMAR-S-${sid}`,
          `Amar HQ baseline supplier ${sid}; XLSX ledger imported`,
          money(row.balance_due),
        ],
      )
      s = ins.rows[0]
      existing.set(sid, s)
      stats.missing_suppliers_created += 1
      await c.query(
        `insert into public.migration_id_map (
           organization_id, source_system, entity_type, source_scope, source_record_id,
           target_table, target_id
         ) values ($1,'amar_solution','supplier','global',$2,'suppliers',$3)
         on conflict do nothing`,
        [org, sid, s.id],
      )
    }
    supplierUuid.set(sid, s.id)
  }

  const baselineIds = [...supplierUuid.values()]

  // Mark exact 151 baseline active; soft-hide recovered extras (keep rows, hide from active lists)
  if (!dryRun) {
    const baselineBarcodes = [...supplierUuid.keys()].map((id) => `AMAR-S-${id}`)
    await c.query(
      `update public.suppliers
       set status = 'active',
           notes = case
             when coalesce(notes,'') like '%BASELINE_151_XLSX%' then notes
             else trim(both from coalesce(notes,'') || ' BASELINE_151_XLSX')
           end,
           updated_at = timezone('utc', now())
       where organization_id=$1 and deleted_at is null and barcode = any($2::text[])`,
      [org, baselineBarcodes],
    )
    const extras = await c.query(
      `update public.suppliers
       set status = 'inactive',
           notes = case
             when coalesce(notes,'') like '%EXTRA_NOT_IN_151_HOLD%' then notes
             else trim(both from coalesce(notes,'') || ' EXTRA_NOT_IN_151_HOLD')
           end,
           updated_at = timezone('utc', now())
       where organization_id=$1 and deleted_at is null
         and barcode like 'AMAR-S-%'
         and barcode <> 'AMAR-S-MISSING'
         and barcode not like 'AMAR-S-PEND-%'
         and not (barcode = any($2::text[]))`,
      [org, baselineBarcodes],
    )
    stats.extras_soft_hidden = extras.rowCount ?? 0
    // Keep system missing party active for orphan document FKs
    await c.query(
      `update public.suppliers
       set status='active', updated_at=timezone('utc', now())
       where organization_id=$1 and deleted_at is null and barcode='AMAR-S-MISSING'`,
      [org],
    )
  }

  // Purchase map by invoice for reference linking
  const purchasesByInvoice = new Map()
  const purchasesBySupplier = new Map()
  const purchRows = (
    await c.query(
      `select id, supplier_id, invoice_no, grand_total, paid_total, due_total, client_txn_key
       from public.purchases
       where organization_id=$1 and deleted_at is null and client_txn_key like 'AMAR-P-%'`,
      [org],
    )
  ).rows
  for (const p of purchRows) {
    if (p.invoice_no) purchasesByInvoice.set(String(p.invoice_no).trim(), p)
    if (!purchasesBySupplier.has(p.supplier_id)) purchasesBySupplier.set(p.supplier_id, [])
    purchasesBySupplier.get(p.supplier_id).push(p)
  }

  // Purchase item stock qty by supplier
  const stockBySupplier = new Map(
    (
      await c.query(
        `select p.supplier_id, coalesce(sum(pi.qty),0)::numeric qty, count(*)::int lines
         from public.purchase_items pi
         join public.purchases p on p.id = pi.purchase_id
         where p.organization_id=$1 and p.deleted_at is null and p.client_txn_key like 'AMAR-P-%'
           and pi.deleted_at is null
         group by p.supplier_id`,
        [org],
      )
    ).rows.map((r) => [r.supplier_id, { qty: Number(r.qty), lines: r.lines }]),
  )

  if (!dryRun && baselineIds.length) {
    const sup = await c.query(
      `update public.supplier_ledger
       set deleted_at = timezone('utc', now()),
           notes = coalesce(notes,'') || ' [superseded by AMAR-XLSX ledger]'
       where organization_id=$1 and deleted_at is null
         and supplier_id = any($2::uuid[])
         and (notes like 'AMAR-LEDGER:%' or notes like 'AMAR-DATED:%' or notes like 'AMAR-XLSX:%'
              or notes like 'AMAR-COL:%' or reference_type in ('amar_cutover','amar_reconcile','amar_supplier_payment'))`,
      [org, baselineIds],
    )
    stats.superseded_lines = sup.rowCount ?? 0
  }

  const existingNotes = new Set(
    (
      await c.query(
        `select notes from public.supplier_ledger
         where organization_id=$1 and deleted_at is null and notes like 'AMAR-XLSX:%'`,
        [org],
      )
    ).rows.map((r) => r.notes),
  )

  const insertRows = []
  for (const r of txns) {
    const sid = String(r.supplier_id)
    const uuid = supplierUuid.get(sid)
    if (!uuid) continue
    const amount = money(r.amount)
    const mapped = mapType(r.type, amount)
    if (!mapped) {
      stats.skipped_unknown_type += 1
      continue
    }
    // Allow Initial Due zero rows (opening marker)
    if (mapped.debit === 0 && mapped.credit === 0 && r.type !== 'Initial Due') {
      stats.skipped_zero_both += 1
      continue
    }
    const key = noteKey(r)
    if (existingNotes.has(key)) {
      stats.idempotent_lines += 1
      continue
    }
    const occurred = parseDate(r.date) || new Date().toISOString()
    const inv = String(r.invoice_no || '').trim()
    const purch = inv ? purchasesByInvoice.get(inv) : null
    insertRows.push([
      org,
      branchIdFromName(r.branch),
      uuid,
      mapped.entry_type,
      mapped.debit,
      mapped.credit,
      0, // balance_after filled later
      purch ? 'purchase' : 'amar_xlsx_ledger',
      purch?.id || null,
      key,
      occurred,
    ])
    existingNotes.add(key)
  }

  if (!dryRun && insertRows.length) {
    const cols = [
      'organization_id',
      'branch_id',
      'supplier_id',
      'entry_type',
      'debit',
      'credit',
      'balance_after',
      'reference_type',
      'reference_id',
      'notes',
      'occurred_at',
    ]
    for (let i = 0; i < insertRows.length; i += 400) {
      const part = insertRows.slice(i, i + 400)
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
      await c.query(`insert into public.supplier_ledger (${cols.join(',')}) values ${tuples}`, params)
      stats.inserted_lines += part.length
    }

    // Recompute running balance_after per supplier (debit increases payable)
    await c.query(
      `with ordered as (
         select id, supplier_id,
                sum(debit - credit) over (
                  partition by supplier_id
                  order by occurred_at, created_at, id
                  rows between unbounded preceding and current row
                ) as bal
         from public.supplier_ledger
         where organization_id=$1 and deleted_at is null and supplier_id = any($2::uuid[])
       )
       update public.supplier_ledger sl
       set balance_after = o.bal, updated_at = timezone('utc', now())
       from ordered o where sl.id = o.id`,
      [org, baselineIds],
    )

    try {
      await c.query(`select public._sync_supplier_ledger_totals()`)
    } catch {
      // optional
    }
  } else {
    stats.inserted_lines = insertRows.length
  }

  // Sync current_due from manifest balance_due for the 151
  const reconOut = []
  for (const row of manifest) {
    const sid = String(row.supplier_id)
    const uuid = supplierUuid.get(sid)
    if (!uuid) continue
    const due = money(row.balance_due)
    const purchase = money(row.total_purchase)
    const paid = money(row.total_paid)
    if (!dryRun) {
      await c.query(
        `update public.suppliers
         set current_due = $3, updated_at = timezone('utc', now())
         where id=$1 and organization_id=$2`,
        [uuid, org, due],
      )
      stats.due_synced += 1
    }

    const ledgerAgg = dryRun
      ? { debit: 0, credit: 0, bal: due, lines: 0, purch_debit: 0, pay_credit: 0, opening_debit: 0 }
      : (
          await c.query(
            `select coalesce(sum(debit),0)::numeric debit,
                    coalesce(sum(credit),0)::numeric credit,
                    coalesce(sum(debit-credit),0)::numeric bal,
                    count(*)::int lines,
                    coalesce(sum(debit) filter (where entry_type='purchase_invoice'),0)::numeric purch_debit,
                    coalesce(sum(credit) filter (where entry_type in ('purchase_payment','payment')),0)::numeric
                      - coalesce(sum(debit) filter (where entry_type in ('purchase_payment','payment')),0)::numeric as pay_credit,
                    coalesce(sum(debit-credit) filter (where entry_type='opening'),0)::numeric opening_debit
             from public.supplier_ledger
             where organization_id=$1 and supplier_id=$2 and deleted_at is null`,
            [org, uuid],
          )
        ).rows[0]

    const purchList = purchasesBySupplier.get(uuid) || []
    const purchTot = purchList.reduce((s, p) => s + Number(p.grand_total || 0), 0)
    const purchPaid = purchList.reduce((s, p) => s + Number(p.paid_total || 0), 0)
    const purchDue = purchList.reduce((s, p) => s + Number(p.due_total || 0), 0)
    const stock = stockBySupplier.get(uuid) || { qty: 0, lines: 0 }
    const srcRecon = reconSrc.find((r) => String(r.supplier_id) === sid)

    const ledgerPurch = Number(ledgerAgg.purch_debit || 0)
    const ledgerPay = Number(ledgerAgg.pay_credit || 0)
    const ledgerBal = Number(ledgerAgg.bal || 0)
    // Purchase: source vs ledger purchase_invoice vs Mahi purchase headers
    const purchaseMatch =
      Math.abs(purchase - ledgerPurch) < 0.02 || Math.abs(purchase - purchTot) < 0.02
    // Payment: source vs net ledger payments vs Mahi purchase paid
    const paymentMatch = Math.abs(paid - ledgerPay) < 0.02 || Math.abs(paid - purchPaid) < 0.02
    // Due: source vs ledger running balance (includes opening / dismiss / returns)
    const dueMatch = Math.abs(due - ledgerBal) < 0.02
    const dueVsPurchases = Math.abs(due - purchDue) < 0.02

    reconOut.push({
      supplier_id: sid,
      name: row.name,
      phone: row.phone,
      target_uuid: uuid,
      source_purchase: purchase,
      source_paid: paid,
      source_due: due,
      ledger_debit: Number(ledgerAgg.debit || 0),
      ledger_credit: Number(ledgerAgg.credit || 0),
      ledger_purchase: ledgerPurch,
      ledger_paid: ledgerPay,
      ledger_opening: Number(ledgerAgg.opening_debit || 0),
      ledger_balance: ledgerBal,
      ledger_lines: Number(ledgerAgg.lines || 0),
      mahi_purchase_headers: purchList.length,
      mahi_purchase_total: Math.round(purchTot * 100) / 100,
      mahi_purchase_paid: Math.round(purchPaid * 100) / 100,
      mahi_purchase_due: Math.round(purchDue * 100) / 100,
      purchase_item_qty: stock.qty,
      purchase_item_lines: stock.lines,
      purchase_match: purchaseMatch,
      payment_match: paymentMatch,
      due_match: dueMatch,
      due_vs_purchase_headers: dueVsPurchases,
      source_recon_status: srcRecon?.status || '',
      accounts_status:
        purchaseMatch && paymentMatch && dueMatch
          ? 'PASS'
          : dueMatch
            ? 'PASS_DUE_LEDGER'
            : 'REVIEW',
    })
  }

  const summary = {
    ...stats,
    baseline_count: 151,
    pass: reconOut.filter((r) => r.accounts_status === 'PASS').length,
    pass_due_ledger: reconOut.filter((r) => r.accounts_status === 'PASS_DUE_LEDGER').length,
    review: reconOut.filter((r) => r.accounts_status === 'REVIEW').length,
    with_purchase_stock_lines: reconOut.filter((r) => r.purchase_item_lines > 0).length,
    with_zero_stock_lines: reconOut.filter((r) => r.purchase_item_lines === 0).length,
    source_txn_rows: txns.length,
  }

  fs.mkdirSync(`${staging}private-reports`, { recursive: true })
  fs.mkdirSync(`${staging}reports`, { recursive: true })
  const csvHeader = Object.keys(reconOut[0] || { supplier_id: 1 }).join(',')
  const csvBody = reconOut
    .map((r) =>
      Object.values(r)
        .map((v) => {
          const s = v == null ? '' : String(v)
          return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
        })
        .join(','),
    )
    .join('\n')
  fs.writeFileSync(`${staging}private-reports/supplier-151-ledger-reconciliation.csv`, `${csvHeader}\n${csvBody}`)
  fs.writeFileSync(
    `${staging}private-reports/supplier-151-ledger-import-summary.json`,
    JSON.stringify({ generated_at: new Date().toISOString(), summary, sample: reconOut.slice(0, 5) }, null, 2),
  )
  fs.writeFileSync(`${staging}reports/supplier-xlsx-ledger-import.json`, JSON.stringify(summary, null, 2))

  console.log(JSON.stringify(summary, null, 2))
} catch (err) {
  stats.errors += 1
  console.error(err)
  process.exitCode = 1
} finally {
  await c.end()
}
