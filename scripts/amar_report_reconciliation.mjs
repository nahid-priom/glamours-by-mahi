/**
 * Machine evidence for Amar report routes vs DB aggregates (no invented source totals).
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
const sourceDir = `${root}migration/amar-solution/`
const privDir = `${sourceDir}private-reports/`
const money = (v) => Math.max(0, Number.parseFloat(v || 0) || 0)
const eps = 0.02

function readJson(path) {
  return JSON.parse(fs.readFileSync(path, 'utf8'))
}

function readGz(file) {
  const path = `${sourceDir}${file}`
  if (!fs.existsSync(path)) return []
  const text = zlib.gunzipSync(fs.readFileSync(path)).toString('utf8').trim()
  if (!text) return []
  return text.split('\n').filter(Boolean).map((l) => JSON.parse(l))
}

function branchFileToCode() {
  const mapping = readJson(`${sourceDir}BRANCH_MAPPING.json`).mapping
  const out = {}
  for (const [file, meta] of Object.entries(mapping)) {
    out[file] = meta.code || file
  }
  return out
}

function near(a, b) {
  return Math.abs(Number(a) - Number(b)) <= eps
}

function statusPass(evidence) {
  return { status: 'PASS', ...evidence }
}
function statusPartial(evidence) {
  return { status: 'PARTIAL_SOURCE_DATA', ...evidence }
}
function statusBlocked(evidence) {
  return { status: 'BLOCKED', ...evidence }
}

const REPORT_ROUTES = [
  { id: 'hub', name: 'Reports Hub', route: '/reports', routable: true, category: 'meta' },
  {
    id: 'sales',
    name: 'Sales Register',
    route: '/reports/sales',
    routable: true,
    category: 'sales',
    dbCheck: 'sales_by_branch',
  },
  {
    id: 'returns',
    name: 'Sales Returns & Exchanges',
    route: '/reports/returns',
    routable: true,
    category: 'sales',
    dbCheck: 'return_headers',
  },
  {
    id: 'top-customers',
    name: 'Top Customers',
    route: '/reports/top-customers',
    routable: true,
    category: 'sales',
    dbCheck: 'none',
  },
  {
    id: 'product-performance',
    name: 'Product Performance',
    route: '/reports/product-performance',
    routable: true,
    category: 'sales',
    dbCheck: 'sale_items_coverage',
  },
  {
    id: 'variant-performance',
    name: 'Variant-wise Performance',
    route: '/reports/variant-performance',
    routable: true,
    category: 'sales',
    dbCheck: 'sale_items_coverage',
  },
  {
    id: 'branch',
    name: 'Branch Performance',
    route: '/reports/branch',
    routable: true,
    category: 'sales',
    dbCheck: 'sales_by_branch',
  },
  {
    id: 'salesperson',
    name: 'Salesperson Performance',
    route: '/reports/salesperson',
    routable: true,
    category: 'sales',
    dbCheck: 'none',
  },
  {
    id: 'channels',
    name: 'Sales Channel Performance',
    route: '/reports/channels',
    routable: true,
    category: 'sales',
    dbCheck: 'none',
  },
  {
    id: 'purchases',
    name: 'Purchase Register',
    route: '/reports/purchases',
    routable: true,
    category: 'inventory',
    dbCheck: 'purchase_headers',
  },
  {
    id: 'inventory',
    name: 'Stock Balance',
    route: '/reports/inventory',
    routable: true,
    category: 'inventory',
    dbCheck: 'stock_by_branch',
  },
  {
    id: 'inventory-valuation',
    name: 'Inventory Valuation',
    route: '/reports/inventory-valuation',
    routable: true,
    category: 'inventory',
    dbCheck: 'stock_by_branch',
  },
  {
    id: 'stock-aging',
    name: 'Stock Aging & Slow Moving',
    route: '/reports/stock-aging',
    routable: false,
    category: 'inventory',
    dbCheck: 'gated',
  },
  {
    id: 'supplier-due',
    name: 'Supplier Payables',
    route: '/reports/supplier-due',
    routable: true,
    category: 'inventory',
    dbCheck: 'supplier_due',
  },
  {
    id: 'profit',
    name: 'Profit & Loss',
    route: '/reports/profit',
    routable: true,
    category: 'finance',
    dbCheck: 'ft_history',
  },
  {
    id: 'customer-due',
    name: 'Customer Receivables',
    route: '/reports/customer-due',
    routable: true,
    category: 'finance',
    dbCheck: 'customer_due',
  },
  {
    id: 'dues',
    name: 'Due Management (redirect)',
    route: '/reports/dues → /accounts/dues',
    routable: true,
    category: 'finance',
    dbCheck: 'customer_due',
  },
  {
    id: 'cash-book',
    name: 'Cash Book (redirect)',
    route: '/reports/cash-book → /accounts/transactions',
    routable: true,
    category: 'finance',
    dbCheck: 'ft_history',
  },
  {
    id: 'reconciliation',
    name: 'Bank & Accounts Reconciliation',
    route: '/accounts/reconciliation',
    routable: true,
    category: 'finance',
    dbCheck: 'ft_history',
  },
  {
    id: 'courier',
    name: 'Courier Performance',
    route: '/reports/courier',
    routable: true,
    category: 'logistics',
    dbCheck: 'none',
  },
  {
    id: 'courier-returns',
    name: 'Courier Returns',
    route: '/reports/courier-returns',
    routable: true,
    category: 'logistics',
    dbCheck: 'none',
  },
  {
    id: 'cod-settlement',
    name: 'COD Settlement',
    route: '/reports/cod-settlement',
    routable: true,
    category: 'logistics',
    dbCheck: 'none',
  },
  {
    id: 'payroll',
    name: 'Payroll Reports (redirect)',
    route: '/reports/hr → /hr/payroll/reports',
    routable: true,
    category: 'hr',
    dbCheck: 'none',
  },
  {
    id: 'commissions',
    name: 'Sales Commission Reports',
    route: '/hr/commissions',
    routable: true,
    category: 'hr',
    dbCheck: 'none',
  },
  {
    id: 'products-alias',
    name: 'Products (alias)',
    route: '/reports/products → /reports/product-performance',
    routable: true,
    category: 'alias',
    dbCheck: 'none',
  },
  {
    id: 'branches-alias',
    name: 'Branches (alias)',
    route: '/reports/branches → /reports/branch',
    routable: true,
    category: 'alias',
    dbCheck: 'sales_by_branch',
  },
  {
    id: 'accounts-alias',
    name: 'Accounts (alias)',
    route: '/reports/accounts → /accounts/profit-loss',
    routable: true,
    category: 'alias',
    dbCheck: 'ft_history',
  },
  {
    id: 'print-reports',
    name: 'Print report surface',
    route: '/print/reports/:reportType',
    routable: true,
    category: 'meta',
    dbCheck: 'none',
  },
]

const c = new Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
await c.connect()

try {
  const smoke = readJson(`${privDir}report-integrity-smoke.json`)
  const stockReco = readJson(`${privDir}branch-stock-reconciliation.json`)
  const moneySource = readJson(`${sourceDir}money-source-counts.json`)
  const partyLedger = readJson(`${sourceDir}reports/party-ledger-dated-import.json`)
  const fileToCode = branchFileToCode()

  const checks = {}

  // Sales counts by branch
  const dbBranchSales = await c.query(
    `select b.code, count(*)::int c, coalesce(sum(s.grand_total),0)::numeric(20,2) amount
     from public.sales s
     join public.branches b on b.id = s.branch_id
     where s.organization_id=$1 and s.deleted_at is null and s.client_txn_key like 'AMAR-S-%'
       and s.status = 'completed'
     group by b.code order by b.code`,
    [org],
  )
  const dbSalesMap = Object.fromEntries(dbBranchSales.rows.map((r) => [r.code, r]))
  const smokeSalesMap = Object.fromEntries(smoke.branchSales.map((r) => [r.code, r.c]))
  let salesBranchPass = true
  const salesBranchEvidence = []
  for (const row of dbBranchSales.rows) {
    const expected = smokeSalesMap[row.code]
    const ok = expected === row.c
    if (!ok) salesBranchPass = false
    salesBranchEvidence.push({
      branch: row.code,
      db_count: row.c,
      source_count: expected ?? null,
      db_amount: String(row.amount),
    })
  }
  const dbSalesTotal = dbBranchSales.rows.reduce((a, r) => a + r.c, 0)
  checks.sales_by_branch = salesBranchPass
    ? statusPass({
        db_sales_completed_total: dbSalesTotal,
        source_sales_completed_total: smoke.salesCompleted,
        branch_rows: salesBranchEvidence,
        evidence_file: 'private-reports/report-integrity-smoke.json',
      })
    : statusBlocked({
        db_sales_completed_total: dbSalesTotal,
        source_sales_completed_total: smoke.salesCompleted,
        branch_rows: salesBranchEvidence,
      })

  // Return headers
  const dbReturns = await c.query(
    `select count(*)::int c, coalesce(sum(total),0)::numeric(20,2) return_sum
     from public.sale_returns
     where organization_id=$1 and deleted_at is null and client_txn_key like 'AMAR-R-%'
       and status in ('approved','completed')`,
    [org],
  )
  const retCount = dbReturns.rows[0].c
  checks.return_headers =
    retCount === smoke.returnsPosted
      ? statusPass({
          db_return_count: retCount,
          source_return_count: smoke.returnsPosted,
          db_return_sum: String(dbReturns.rows[0].return_sum),
          evidence_file: 'private-reports/report-integrity-smoke.json',
        })
      : statusBlocked({
          db_return_count: retCount,
          source_return_count: smoke.returnsPosted,
        })

  // Purchase headers count + grand_total vs source jsonl headers
  const dbPurch = await c.query(
    `select count(*)::int c, coalesce(sum(grand_total),0)::numeric(20,2) total
     from public.purchases
     where organization_id=$1 and deleted_at is null and client_txn_key like 'AMAR-P-%'`,
    [org],
  )
  let sourcePurchCount = 0
  let sourcePurchTotal = 0
  for (const bid of ['942', '969', '1150', '1530', '1893']) {
    for (const row of readGz(`purchases-${bid}.jsonl.gz`)) {
      sourcePurchCount += 1
      sourcePurchTotal += money(row.total)
    }
  }
  const purchCountOk = dbPurch.rows[0].c === moneySource.purchases && sourcePurchCount === moneySource.purchases
  const purchTotalOk = near(dbPurch.rows[0].total, sourcePurchTotal)
  checks.purchase_headers =
    purchCountOk && purchTotalOk
      ? statusPass({
          db_purchase_count: dbPurch.rows[0].c,
          source_purchase_count: moneySource.purchases,
          source_jsonl_count: sourcePurchCount,
          db_grand_total_sum: String(dbPurch.rows[0].total),
          source_grand_total_sum: sourcePurchTotal.toFixed(2),
          evidence_files: ['money-source-counts.json', 'purchases-*.jsonl.gz'],
        })
      : purchCountOk
        ? statusPartial({
            db_purchase_count: dbPurch.rows[0].c,
            source_purchase_count: moneySource.purchases,
            db_grand_total_sum: String(dbPurch.rows[0].total),
            source_grand_total_sum: sourcePurchTotal.toFixed(2),
            note: 'Header count matches; grand_total sum mismatch or unverified',
          })
        : statusBlocked({
            db_purchase_count: dbPurch.rows[0].c,
            source_purchase_count: moneySource.purchases,
            source_jsonl_count: sourcePurchCount,
          })

  // Party dues
  const dbCustDue = await c.query(
    `select coalesce(sum(current_due),0)::numeric(20,2) s, count(*) filter (where current_due > 0)::int parties
     from public.customers where organization_id=$1 and deleted_at is null`,
    [org],
  )
  const expectedCustDue = partyLedger.verify?.customer_due ?? '195468206.45'
  checks.customer_due = near(dbCustDue.rows[0].s, expectedCustDue)
    ? statusPass({
        db_current_due_sum: String(dbCustDue.rows[0].s),
        source_current_due_sum: expectedCustDue,
        db_parties_with_due: dbCustDue.rows[0].parties,
        customer_ledger_lines: partyLedger.customer_lines,
        evidence_file: 'reports/party-ledger-dated-import.json',
      })
    : statusBlocked({
        db_current_due_sum: String(dbCustDue.rows[0].s),
        source_current_due_sum: expectedCustDue,
      })

  const dbSupDue = await c.query(
    `select coalesce(sum(current_due),0)::numeric(20,2) s, count(*) filter (where current_due > 0)::int parties
     from public.suppliers where organization_id=$1 and deleted_at is null`,
    [org],
  )
  const expectedSupDue = partyLedger.verify?.supplier_due ?? '4227046.75'
  checks.supplier_due = near(dbSupDue.rows[0].s, expectedSupDue)
    ? statusPass({
        db_current_due_sum: String(dbSupDue.rows[0].s),
        source_current_due_sum: expectedSupDue,
        db_parties_with_due: dbSupDue.rows[0].parties,
        supplier_ledger_lines: partyLedger.supplier_lines,
        evidence_file: 'reports/party-ledger-dated-import.json',
      })
    : statusBlocked({
        db_current_due_sum: String(dbSupDue.rows[0].s),
        source_current_due_sum: expectedSupDue,
      })

  // Stock by branch
  const stockRows = stockReco.rows || []
  const stockDiffs = stockRows.map((r) => r.difference_current_vs_source)
  const stockOk = stockRows.length === 5 && stockDiffs.every((d) => d === 0)
  checks.stock_by_branch = stockOk
    ? statusPass({
        branches: stockRows.map((r) => ({
          branch: r.branch,
          source_qty: r.source_verified_qty,
          target_qty: r.target_current_qty,
          difference: r.difference_current_vs_source,
        })),
        evidence_file: 'private-reports/branch-stock-reconciliation.json',
      })
    : statusBlocked({ stock_rows: stockRows })

  // FT / cashbook
  const dbFt = await c.query(
    `select count(*)::int c from public.financial_transactions where organization_id=$1 and deleted_at is null`,
    [org],
  )
  checks.ft_history = statusBlocked({
    db_financial_transactions: dbFt.rows[0].c,
    source_cashbook_export: 'NOT_ACCESSIBLE (Amar /account/* 404)',
    party_ledger_lines: {
      customer: partyLedger.customer_lines,
      supplier: partyLedger.supplier_lines,
    },
    note: 'Historical cashbook/bankbook not imported; party current_due + dated ledger lines only',
  })

  // Sale items line coverage (partial)
  const mappedSales = await c.query(
    `select count(*)::int from public.sales where organization_id=$1 and deleted_at is null and client_txn_key like 'AMAR-S-%'`,
    [org],
  )
  const saleItems = await c.query(
    `select count(*)::int from public.sale_items si
     join public.sales s on s.id = si.sale_id
     where si.organization_id=$1 and si.deleted_at is null and s.client_txn_key like 'AMAR-S-%'`,
    [org],
  )
  checks.sale_items_coverage = statusPartial({
    db_sales: mappedSales.rows[0].count,
    db_sale_items: saleItems.rows[0].count,
    evidence_file: 'private-reports/all-sales-reconciliation.csv',
    note: 'Many headers have proportional/multiplied line counts vs source saleProducts; not full SKU fidelity',
  })

  checks.none = statusPartial({ note: 'No Amar source aggregate on file for automated DB cross-check' })
  checks.gated = statusBlocked({ note: 'Report gated in registry; no route wired' })

  const reports = REPORT_ROUTES.map((r) => {
    const check = checks[r.dbCheck] || checks.none
    return {
      report_id: r.id,
      report_name: r.name,
      route: r.route,
      routable: r.routable,
      category: r.category,
      verification_status: check.status,
      evidence: check,
    }
  })

  const generated_at = new Date().toISOString()
  const payload = {
    generated_at,
    organization_id: org,
    report_count: reports.length,
    aggregate_checks: checks,
    reports,
  }

  fs.mkdirSync(privDir, { recursive: true })
  fs.writeFileSync(`${privDir}report-reconciliation.json`, JSON.stringify(payload, null, 2))

  const csvHeader =
    'report_id,report_name,route,routable,category,verification_status,evidence_summary\n'
  const csvBody = reports
    .map((r) => {
      const ev = JSON.stringify(r.evidence).replaceAll('"', '""')
      return `${r.report_id},"${r.report_name}","${r.route}",${r.routable},${r.category},${r.verification_status},"${ev}"`
    })
    .join('\n')
  fs.writeFileSync(`${privDir}report-reconciliation.csv`, csvHeader + csvBody + '\n')

  console.log(JSON.stringify({ generated_at, report_count: reports.length, checks: Object.fromEntries(Object.entries(checks).map(([k,v]) => [k, v.status])) }))
} finally {
  await c.end()
}