/**
 * Mode B opening stock helper.
 * - Always writes inventory/financial cutover reports.
 * - Calls create_opening_stock ONLY when AMAR_OPENING_STOCK_JSON provides verified qty rows.
 * - Never invents stock from missing Amar stock APIs.
 * - Never replays historical sales/returns into inventory.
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
const source = `${root}migration/amar-solution/`
const priv = `${source}private-reports/`
const reports = `${source}reports/`
fs.mkdirSync(priv, { recursive: true })
fs.mkdirSync(reports, { recursive: true })

function csvEscape(v) {
  const s = v == null ? '' : String(v)
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

const c = new Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
await c.connect()
try {
  const tables = (
    await c.query(
      `select table_name from information_schema.tables
       where table_schema='public' and table_name in (
         'branch_inventory','inventory_balances','stock_balances','product_stock','stock_ledger'
       )`,
    )
  ).rows.map((r) => r.table_name)

  const branches = (
    await c.query(
      `select id, code, name from public.branches
       where organization_id=$1 and deleted_at is null order by code`,
      [org],
    )
  ).rows

  const variantCount = (
    await c.query(
      `select count(*)::int c from public.product_variants where organization_id=$1 and deleted_at is null`,
      [org],
    )
  ).rows[0].c

  let inventoryBalances = []
  if (tables.includes('inventory_balances')) {
    inventoryBalances = (
      await c.query(
        `select location_id, count(*)::int variants, coalesce(sum(quantity),0)::numeric qty
         from public.inventory_balances
         where organization_id=$1
         group by location_id`,
        [org],
      )
    ).rows
  }

  const customerDue = (
    await c.query(
      `select coalesce(sum(current_due),0)::numeric due,
              count(*) filter (where current_due > 0)::int with_due
       from public.customers where organization_id=$1 and deleted_at is null`,
      [org],
    )
  ).rows[0]
  const supplierDue = (
    await c.query(
      `select coalesce(sum(current_due),0)::numeric due,
              count(*) filter (where current_due > 0)::int with_due
       from public.suppliers where organization_id=$1 and deleted_at is null`,
      [org],
    )
  ).rows[0]

  const discoveryPath = `${reports}source-discovery.json`
  const discovery = fs.existsSync(discoveryPath) ? JSON.parse(fs.readFileSync(discoveryPath, 'utf8')) : []
  const stockDiscovery = discovery.filter((d) => /stock|inventory/i.test(d.entity || ''))
  const stockAvailable = stockDiscovery.some((d) => d.availability_status === 'available')

  const verifiedPath = env.AMAR_OPENING_STOCK_JSON || `${source}verified-opening-stock.json`
  let verifiedRows = []
  if (fs.existsSync(verifiedPath)) {
    verifiedRows = JSON.parse(fs.readFileSync(verifiedPath, 'utf8'))
    if (!Array.isArray(verifiedRows)) verifiedRows = verifiedRows.rows || []
  }

  const posted = []
  const blocked = []
  if (verifiedRows.length && stockAvailable === false) {
    // Still allow explicit verified file even if live API blocked — file is the evidence.
  }
  if (verifiedRows.length) {
    for (const row of verifiedRows) {
      const branchId = row.branch_id
      const variantId = row.variant_id
      const qty = Number(row.quantity)
      if (!branchId || !variantId || !(qty > 0)) {
        blocked.push({ ...row, status: 'BLOCKED', resolution: 'invalid_verified_row' })
        continue
      }
      try {
        const payload = {
          branch_id: branchId,
          variant_id: variantId,
          quantity: qty,
          client_txn_key: row.client_txn_key || `AMAR-OPEN-${variantId}-${branchId}`,
          notes: row.notes || 'Amar Mode B verified opening stock',
        }
        const res = await c.query(`select public.create_opening_stock($1::jsonb) as result`, [
          JSON.stringify(payload),
        ])
        posted.push({
          branch_id: branchId,
          variant_id: variantId,
          quantity: qty,
          status: 'POSTED',
          result: res.rows[0]?.result,
        })
      } catch (e) {
        blocked.push({
          branch_id: branchId,
          variant_id: variantId,
          quantity: qty,
          status: 'BLOCKED',
          resolution: e.message,
        })
      }
    }
  } else {
    for (const b of branches) {
      blocked.push({
        branch: b.code,
        warehouse: b.id,
        product: '',
        variant: '',
        source_closing_stock: '',
        previous_target_stock: '',
        expected_target_stock: '',
        actual_target_stock: '',
        difference: '',
        resolution: 'SOURCE_STOCK_UNAVAILABLE',
        status: 'BLOCKED',
      })
    }
  }

  const invCsvHeaders = [
    'branch',
    'warehouse',
    'product',
    'variant',
    'source_closing_stock',
    'previous_target_stock',
    'previous_migration_stock_effect',
    'native_erp_stock_effect',
    'expected_target_stock',
    'actual_target_stock',
    'difference',
    'resolution',
    'status',
  ]
  const invRows = blocked.map((r) => ({
    branch: r.branch || '',
    warehouse: r.warehouse || r.branch_id || '',
    product: r.product || '',
    variant: r.variant || r.variant_id || '',
    source_closing_stock: r.source_closing_stock || '',
    previous_target_stock: r.previous_target_stock || '',
    previous_migration_stock_effect: 'none_mode_b',
    native_erp_stock_effect: '',
    expected_target_stock: r.expected_target_stock || '',
    actual_target_stock: r.actual_target_stock || '',
    difference: r.difference || '',
    resolution: r.resolution || '',
    status: r.status || 'BLOCKED',
  }))
  fs.writeFileSync(
    `${priv}inventory-reconciliation.csv`,
    [invCsvHeaders.join(','), ...invRows.map((r) => invCsvHeaders.map((h) => csvEscape(r[h])).join(','))].join(
      '\n',
    ) + '\n',
  )

  const balCsv = [
    'party_type,metric,value,status',
    `customer,current_due_sum,${customerDue.due},MODE_B_FROM_MASTERS`,
    `customer,parties_with_due,${customerDue.with_due},MODE_B_FROM_MASTERS`,
    `supplier,current_due_sum,${supplierDue.due},MODE_B_FROM_MASTERS`,
    `supplier,parties_with_due,${supplierDue.with_due},MODE_B_FROM_MASTERS`,
    `financial_transactions,count,0,SOURCE_DETAIL_UNAVAILABLE`,
    `purchases,count,0,SOURCE_DETAIL_UNAVAILABLE`,
  ].join('\n')
  fs.writeFileSync(`${priv}customer-balance-reconciliation.csv`, balCsv + '\n')
  fs.writeFileSync(`${priv}supplier-balance-reconciliation.csv`, balCsv + '\n')
  fs.writeFileSync(`${priv}financial-reconciliation.csv`, balCsv + '\n')

  const snapshot = {
    organization_id: org,
    mode: 'B',
    tables,
    branches: branches.map((b) => ({ id: b.id, code: b.code, name: b.name })),
    variant_count: variantCount,
    inventory_balances_by_location: inventoryBalances,
    stock_discovery: stockDiscovery,
    verified_opening_rows: verifiedRows.length,
    posted_opening: posted.length,
    blocked_scopes: blocked.length,
    customer_current_due_sum: customerDue.due,
    supplier_current_due_sum: supplierDue.due,
    blocker: verifiedRows.length
      ? null
      : 'No verified Amar branch/variant closing stock file and stock APIs not available for automated cutover. Party current_due retained from master import as Mode B opening AR/AP.',
    accounting_note:
      'Mode B: historical Amar sales/returns loaded for reporting without FT/journal/stock replay. Opening stock posts only from verified-opening-stock.json or AMAR_OPENING_STOCK_JSON.',
    note: 'No invented stock adjustments performed',
  }
  fs.writeFileSync(`${reports}mode-b-opening-stock.json`, JSON.stringify(snapshot, null, 2))
  console.log(JSON.stringify(snapshot))
} finally {
  await c.end()
}
