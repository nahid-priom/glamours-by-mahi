/**
 * Exact Amar alignment orchestrator (Mode B / AMAR-* operational tables).
 *
 * Order:
 * 1) Ensure AMAR-S-MISSING / AMAR-C-MISSING system parties
 * 2) Customer merge from amarsolution_migration_data/01 (optional spawn)
 * 3) Supplier XLSX 151 ledgers (optional spawn)
 * 4) Apply 45 PENDING_LEDGER_SUMMARY_ONLY suppliers (due only, no fake ledger lines)
 * 5) Cross-check 05_core_entities (report)
 * 6) Stock sync (optional spawn)
 * 7) Link-repair orphan Amar purchases/sales → MISSING party + MISSING_AMAR_DATA tag
 * 8) Evidence JSON + CSV
 *
 * Flags: --dry-run --skip-customers --skip-suppliers --skip-stock --use-cached-stock
 * Never calls sale/purchase approve/payment RPCs.
 */
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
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
for (const [k, v] of Object.entries(env)) {
  if (!process.env[k]) process.env[k] = v
}

const org = env.MIGRATION_ORG_ID || 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
const staging = `${root}migration/amar-solution/`
const hold = `${root}MAHI_ERP_151_LEDGERS_45_SUMMARIES_HOLD(1)/`
const pack = `${root}amarsolution_migration_data/`
const mapping = JSON.parse(fs.readFileSync(`${staging}BRANCH_MAPPING.json`, 'utf8')).mapping
const HQ = mapping['942'].branch_id

const dryRun = process.argv.includes('--dry-run')
const skipCustomers = process.argv.includes('--skip-customers')
const skipSuppliers = process.argv.includes('--skip-suppliers')
const skipStock = process.argv.includes('--skip-stock')
const useCachedStock = process.argv.includes('--use-cached-stock')

const MISSING_NAME = 'Missing data in Amar Solutions'
const TAG_MISSING = 'MISSING_AMAR_DATA'
const TAG_PENDING = 'PENDING_LEDGER_SUMMARY_ONLY'
const TAG_ITEMS_404 = 'ITEMS_SOURCE_404'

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
  if (!fs.existsSync(file)) return []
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

function runNode(script, extraArgs = []) {
  const args = [script, ...extraArgs]
  console.log('spawn', 'node', args.join(' '))
  if (dryRun) return { status: 0, skipped: true }
  const res = spawnSync(process.execPath, args, {
    cwd: root,
    env: process.env,
    encoding: 'utf8',
    maxBuffer: 50 * 1024 * 1024,
  })
  if (res.stdout) process.stdout.write(res.stdout.slice(-4000))
  if (res.status !== 0) {
    console.error(res.stderr || res.stdout)
    throw new Error(`${script} failed with status ${res.status}`)
  }
  return { status: res.status }
}

const report = {
  dry_run: dryRun,
  generated_at: new Date().toISOString(),
  steps: {},
  missing_purchases: [],
  missing_sales: [],
  pending_suppliers: [],
  core_entities_check: {},
  acceptance: {},
  errors: [],
}

const c = new Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
await c.connect()

try {
  // --- 1) System MISSING parties ---
  console.log('1) ensure MISSING parties')
  let missingSupplierId = null
  let missingCustomerId = null
  if (!dryRun) {
    const hitS = await c.query(
      `select id from public.suppliers
       where organization_id=$1 and deleted_at is null
         and (barcode='AMAR-S-MISSING' or phone='AMAR-MISSING-S')
       limit 1`,
      [org],
    )
    if (hitS.rows[0]) {
      missingSupplierId = hitS.rows[0].id
      await c.query(
        `update public.suppliers set name=$3, barcode='AMAR-S-MISSING', phone='AMAR-MISSING-S',
           status='active', notes=$4, updated_at=timezone('utc', now())
         where id=$1 and organization_id=$2`,
        [missingSupplierId, org, MISSING_NAME, `AMAR system party ${TAG_MISSING}`],
      )
    } else {
      const created = await c.query(
        `insert into public.suppliers (
           organization_id, branch_id, name, phone, barcode, current_due, status, notes
         ) values ($1,$2,$3,'AMAR-MISSING-S','AMAR-S-MISSING',0,'active',$4) returning id`,
        [org, HQ, MISSING_NAME, `AMAR system party ${TAG_MISSING}`],
      )
      missingSupplierId = created.rows[0].id
    }

    const hitC = await c.query(
      `select id from public.customers
       where organization_id=$1 and deleted_at is null
         and (barcode='AMAR-C-MISSING' or phone='AMAR-MISSING-C')
       limit 1`,
      [org],
    )
    if (hitC.rows[0]) {
      missingCustomerId = hitC.rows[0].id
      await c.query(
        `update public.customers set name=$3, barcode='AMAR-C-MISSING', phone='AMAR-MISSING-C',
           status='active', notes=$4, updated_at=timezone('utc', now())
         where id=$1 and organization_id=$2`,
        [missingCustomerId, org, MISSING_NAME, `AMAR system party ${TAG_MISSING}`],
      )
    } else {
      const created = await c.query(
        `insert into public.customers (
           organization_id, branch_id, name, phone, barcode, current_due, current_advance, status, notes
         ) values ($1,$2,$3,'AMAR-MISSING-C','AMAR-C-MISSING',0,0,'active',$4) returning id`,
        [org, HQ, MISSING_NAME, `AMAR system party ${TAG_MISSING}`],
      )
      missingCustomerId = created.rows[0].id
    }
  }
  report.steps.missing_parties = { missingSupplierId, missingCustomerId }
  console.log(report.steps.missing_parties)

  // --- 2) Customers ---
  if (!skipCustomers) {
    console.log('2) customer merge')
    runNode(`${root}scripts/merge_amar_migration_customers.mjs`)
    report.steps.customers = 'ran merge_amar_migration_customers.mjs'
    if (!dryRun && missingCustomerId) {
      await c.query(
        `update public.customers set status='active', updated_at=timezone('utc', now())
         where organization_id=$1 and barcode='AMAR-C-MISSING'`,
        [org],
      )
    }
  } else {
    report.steps.customers = 'skipped'
  }

  // --- 3) Supplier XLSX 151 ---
  if (!skipSuppliers) {
    console.log('3) supplier xlsx 151')
    runNode(`${root}scripts/seed_amar_supplier_xlsx_ledgers.mjs`)
    report.steps.suppliers_xlsx = 'ran seed_amar_supplier_xlsx_ledgers.mjs'
    if (!dryRun && missingSupplierId) {
      await c.query(
        `update public.suppliers set status='active', updated_at=timezone('utc', now())
         where organization_id=$1 and barcode='AMAR-S-MISSING'`,
        [org],
      )
    }
  } else {
    report.steps.suppliers_xlsx = 'skipped'
  }

  // --- 4) Pending 45 summary-only ---
  console.log('4) pending 45 summary suppliers')
  const pendingRows = readCsv(`${hold}02_report_and_audit/pending_supplier_ledgers.csv`)
  // Enrich from individual SUMMARY_ONLY files when present
  const summaryByKey = new Map()
  const pendingDir = `${hold}03_pending_supplier_summary_ONLY`
  if (fs.existsSync(pendingDir)) {
    for (const f of fs.readdirSync(pendingDir).filter((x) => x.endsWith('.csv'))) {
      const rows = readCsv(path.join(pendingDir, f))
      if (!rows[0]) continue
      const r = rows[0]
      const key = `${r.branch_id}:${r.source_report_row}`
      summaryByKey.set(key, r)
    }
  }

  let pendingUpserted = 0
  for (const row of pendingRows) {
    const branchIdAmar = String(row.branch_id).trim()
    const reportRow = String(row.source_report_row).trim()
    const key = `${branchIdAmar}:${reportRow}`
    const rich = summaryByKey.get(key) || row
    const barcode = `AMAR-S-PEND-${branchIdAmar}-${reportRow}`
    const branchUuid = mapping[branchIdAmar]?.branch_id || HQ
    const due = money(rich.net_due ?? row.net_due)
    const baseName = String(rich.supplier_name || row.supplier_name || `Pending ${reportRow}`).trim()
    // Unique (org, lower(name)) — disambiguate pending branch summaries
    const name = `${baseName} (Amar pending ${branchIdAmar}-${reportRow})`
    let phone = String(rich.phone || row.phone || '').trim() || null
    if (phone === '123' || !phone) phone = `PEND-${branchIdAmar}-${reportRow}`
    const notes = `PENDING_LEDGER_SUMMARY_ONLY Missing data in Amar Solutions; branch=${rich.branch_name || row.branch_name}; purchases=${rich.purchase_count || row.purchase_count}`

    report.pending_suppliers.push({ barcode, name, due, branchIdAmar })

    if (dryRun) {
      pendingUpserted += 1
      continue
    }

    const existing = await c.query(
      `select id from public.suppliers where organization_id=$1 and barcode=$2 and deleted_at is null`,
      [org, barcode],
    )
    if (existing.rows[0]) {
      await c.query(
        `update public.suppliers set
           name=$3, phone=coalesce($4, phone), branch_id=$5, current_due=$6, status='inactive',
           notes=$7, updated_at=timezone('utc', now())
         where id=$1 and organization_id=$2`,
        [existing.rows[0].id, org, name, phone, branchUuid, due, notes],
      )
    } else {
      if (phone) {
        const clash = await c.query(
          `select id from public.suppliers where organization_id=$1 and deleted_at is null and phone=$2 limit 1`,
          [org, phone],
        )
        if (clash.rows.length) phone = `${phone}-PEND-${reportRow}`
      }
      await c.query(
        `insert into public.suppliers (
           organization_id, branch_id, name, phone, barcode, current_due, status, notes
         ) values ($1,$2,$3,$4,$5,$6,'inactive',$7)`,
        [org, branchUuid, name, phone, barcode, due, notes],
      )
    }
    pendingUpserted += 1
  }
  report.steps.pending_45 = { upserted: pendingUpserted, source_rows: pendingRows.length }

  // --- 5) Core entities cross-check (report only) ---
  console.log('5) core entities check')
  const coreSuppliers = readCsv(`${pack}05_core_entities/suppliers_report.csv`)
  const corePurchases = readCsv(`${pack}05_core_entities/purchases_list.csv`)
  const liveSup = await c.query(
    `select
       count(*) filter (where barcode like 'AMAR-S-%' and notes like '%BASELINE_151_XLSX%' and deleted_at is null)::int baseline151,
       count(*) filter (where barcode like 'AMAR-S-PEND-%' and deleted_at is null)::int pending45,
       count(*) filter (where barcode like 'AMAR-S-%' and deleted_at is null and status='active')::int active
     from public.suppliers where organization_id=$1`,
    [org],
  )
  const livePurch = await c.query(
    `select count(*)::int n from public.purchases
     where organization_id=$1 and deleted_at is null and client_txn_key like 'AMAR-P-%'`,
    [org],
  )
  report.core_entities_check = {
    package_suppliers_report_rows: coreSuppliers.length,
    package_purchases_list_rows: corePurchases.length,
    live_suppliers: liveSup.rows[0],
    live_amar_purchases: livePurch.rows[0].n,
  }

  // --- 6) Stock ---
  if (!skipStock) {
    console.log('6) stock sync')
    const args = useCachedStock ? ['--use-cached'] : []
    runNode(`${root}scripts/sync_amar_migration_stock.mjs`, args)
    report.steps.stock = useCachedStock ? 'ran sync --use-cached' : 'ran sync (live export)'
  } else {
    report.steps.stock = 'skipped'
  }

  // --- 7) Link repair ---
  console.log('7) link repair orphans')
  let purchRepaired = 0
  let saleRepaired = 0
  if (!dryRun && missingSupplierId) {
    const purch = await c.query(
      `update public.purchases p set
         supplier_id = $2,
         note = case
           when coalesce(note,'') like '%${TAG_MISSING}%' then note
           else trim(both from coalesce(note,'') || ' ${TAG_MISSING}')
         end,
         updated_at = timezone('utc', now())
       where p.organization_id=$1 and p.deleted_at is null and p.client_txn_key like 'AMAR-P-%'
         and (p.supplier_id is null or not exists (
           select 1 from public.suppliers s where s.id=p.supplier_id and s.deleted_at is null
         ))
       returning p.id, p.invoice_no, p.grand_total, p.client_txn_key`,
      [org, missingSupplierId],
    )
    purchRepaired = purch.rowCount ?? 0
    for (const r of purch.rows) {
      report.missing_purchases.push({
        id: r.id,
        invoice_no: r.invoice_no,
        grand_total: r.grand_total,
        client_txn_key: r.client_txn_key,
      })
    }
  }
  if (!dryRun && missingCustomerId) {
    const sales = await c.query(
      `update public.sales s set
         customer_id = $2,
         note = case
           when coalesce(note,'') like '%${TAG_MISSING}%' then note
           else trim(both from coalesce(note,'') || ' ${TAG_MISSING}')
         end,
         updated_at = timezone('utc', now())
       where s.organization_id=$1 and s.deleted_at is null and s.client_txn_key like 'AMAR-%'
         and (s.customer_id is null or not exists (
           select 1 from public.customers c where c.id=s.customer_id and c.deleted_at is null
         ))
       returning s.id, s.invoice_no, s.grand_total, s.client_txn_key`,
      [org, missingCustomerId],
    )
    saleRepaired = sales.rowCount ?? 0
    for (const r of sales.rows) {
      report.missing_sales.push({
        id: r.id,
        invoice_no: r.invoice_no,
        grand_total: r.grand_total,
        client_txn_key: r.client_txn_key,
      })
    }
  }
  report.steps.link_repair = { purchRepaired, saleRepaired }

  // Ensure ITEMS_SOURCE_404 purchases also carry MISSING_AMAR_DATA for UI consistency (amounts unchanged)
  if (!dryRun) {
    await c.query(
      `update public.purchases
       set note = case
         when coalesce(note,'') like '%${TAG_MISSING}%' then note
         else trim(both from coalesce(note,'') || ' ${TAG_MISSING}')
       end,
       updated_at = timezone('utc', now())
       where organization_id=$1 and deleted_at is null and client_txn_key like 'AMAR-P-%'
         and coalesce(note,'') like '%${TAG_ITEMS_404}%'`,
      [org],
    )
  }

  // --- 8) Acceptance + dedupe audit ---
  console.log('8) acceptance + dedupe audit')
  const acceptance = await c.query(
    `select
       (select count(*)::int from customers where organization_id=$1 and deleted_at is null and notes like '%FINAL_CUSTOMER_SET%') customers_final,
       (select count(*)::int from customers where organization_id=$1 and deleted_at is null and status='active' and notes like '%FINAL_CUSTOMER_SET%') customers_active_final,
       (select count(*)::int from suppliers where organization_id=$1 and deleted_at is null and notes like '%BASELINE_151_XLSX%') suppliers_151,
       (select count(*)::int from suppliers where organization_id=$1 and deleted_at is null and barcode like 'AMAR-S-PEND-%') suppliers_pending45,
       (select count(*)::int from purchases where organization_id=$1 and deleted_at is null and client_txn_key like 'AMAR-P-%' and coalesce(note,'') like '%${TAG_ITEMS_404}%') purchases_items_404,
       (select count(*)::int from purchases where organization_id=$1 and deleted_at is null and client_txn_key like 'AMAR-P-%' and coalesce(note,'') like '%${TAG_MISSING}%') purchases_missing_tag,
       (select coalesce(sum(ib.quantity),0)::numeric from inventory_balances ib
          join stock_locations sl on sl.id=ib.location_id and sl.deleted_at is null and sl.location_type='saleable'
          join branches b on b.id=sl.branch_id and b.deleted_at is null and b.is_active
        where ib.organization_id=$1 and ib.deleted_at is null) stock_qty
    `,
    [org],
  )
  report.acceptance = acceptance.rows[0]

  const dedupe = await c.query(
    `select
       (select count(*)::int from (
          select client_txn_key from public.sales
          where organization_id=$1 and deleted_at is null and client_txn_key like 'AMAR-S-%'
          group by client_txn_key having count(*) > 1
        ) d) sales_dup_keys,
       (select count(*)::int from (
          select client_txn_key from public.purchases
          where organization_id=$1 and deleted_at is null and client_txn_key like 'AMAR-P-%'
          group by client_txn_key having count(*) > 1
        ) d) purchases_dup_keys,
       (select count(*)::int from (
          select idempotency_key from public.stock_ledger
          where organization_id=$1 and idempotency_key like 'AMAR-OPEN:%'
          group by idempotency_key having count(*) > 1
        ) d) opening_stock_dup_keys,
       (select count(*)::int from public.sales
          where organization_id=$1 and deleted_at is null and client_txn_key like 'AMAR-S-%') sales_amar,
       (select count(*)::int from public.purchases
          where organization_id=$1 and deleted_at is null and client_txn_key like 'AMAR-P-%') purchases_amar,
       (select status from public.customers
          where organization_id=$1 and deleted_at is null and barcode='AMAR-C-MISSING' limit 1) missing_customer_status,
       (select status from public.suppliers
          where organization_id=$1 and deleted_at is null and barcode='AMAR-S-MISSING' limit 1) missing_supplier_status
    `,
    [org],
  )
  report.dedupe_audit = dedupe.rows[0]
  if (
    Number(report.dedupe_audit.sales_dup_keys) > 0 ||
    Number(report.dedupe_audit.purchases_dup_keys) > 0 ||
    Number(report.dedupe_audit.opening_stock_dup_keys) > 0
  ) {
    report.errors.push('DUPLICATE_AMAR_KEYS_DETECTED')
  }

  fs.mkdirSync(`${staging}private-reports`, { recursive: true })
  fs.mkdirSync(`${staging}reports`, { recursive: true })
  fs.writeFileSync(
    `${staging}private-reports/align-amar-packages-summary.json`,
    JSON.stringify(report, null, 2),
  )
  fs.writeFileSync(`${staging}reports/align-amar-packages.json`, JSON.stringify(report, null, 2))

  const csvLines = ['kind,id,invoice_no,grand_total,client_txn_key']
  for (const r of report.missing_purchases) {
    csvLines.push(['purchase', r.id, r.invoice_no, r.grand_total, r.client_txn_key].join(','))
  }
  for (const r of report.missing_sales) {
    csvLines.push(['sale', r.id, r.invoice_no, r.grand_total, r.client_txn_key].join(','))
  }
  fs.writeFileSync(`${staging}private-reports/align-amar-missing-links.csv`, csvLines.join('\n'))

  console.log(JSON.stringify({ ok: true, acceptance: report.acceptance, steps: report.steps }, null, 2))
} catch (err) {
  report.errors.push(String(err?.message || err))
  console.error(err)
  fs.mkdirSync(`${staging}private-reports`, { recursive: true })
  fs.writeFileSync(
    `${staging}private-reports/align-amar-packages-summary.json`,
    JSON.stringify(report, null, 2),
  )
  process.exitCode = 1
} finally {
  await c.end()
}
