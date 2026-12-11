/**
 * Amar finalization conflict / reconciliation audit (read + report writes only).
 * Produces private-reports CSVs and a compact conflict register.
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
const source = `${root}migration/amar-solution/`
const priv = `${source}private-reports/`
const reports = `${source}reports/`
fs.mkdirSync(priv, { recursive: true })
fs.mkdirSync(reports, { recursive: true })

function readGz(file) {
  const path = `${source}${file}`
  if (!fs.existsSync(path)) return []
  const text = zlib.gunzipSync(fs.readFileSync(path)).toString('utf8').trim()
  if (!text) return []
  return text.split('\n').filter(Boolean).map((l) => JSON.parse(l))
}

function csvEscape(v) {
  const s = v == null ? '' : String(v)
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

function writeCsv(path, headers, rows) {
  const lines = [headers.join(',')]
  for (const row of rows) lines.push(headers.map((h) => csvEscape(row[h])).join(','))
  fs.writeFileSync(path, lines.join('\n') + '\n')
}

const conflicts = []
function addConflict(c) {
  conflicts.push({
    conflict_id: c.conflict_id || `C-${conflicts.length + 1}`,
    entity_type: c.entity_type || '',
    source_identity: c.source_identity || '',
    source_branch: c.source_branch || '',
    target_uuid: c.target_uuid || '',
    target_branch: c.target_branch || '',
    field_name: c.field_name || '',
    source_value: c.source_value || '',
    target_value: c.target_value || '',
    conflict_type: c.conflict_type || '',
    severity: c.severity || 'info',
    recommended_resolution: c.recommended_resolution || '',
    selected_resolution: c.selected_resolution || '',
    resolution_reason: c.resolution_reason || '',
    evidence_reference: c.evidence_reference || '',
    resolution_status: c.resolution_status || 'OPEN',
  })
}

const branchMap = JSON.parse(fs.readFileSync(`${source}BRANCH_MAPPING.json`, 'utf8')).mapping
const bids = ['942', '969', '1150', '1530', '1893']

const originalSales = new Map()
let originalItems = 0
for (const bid of bids) {
  for (const row of readGz(`sales-${bid}.jsonl.gz`)) {
    originalSales.set(String(row.id), { ...row, _file_branch: bid })
    originalItems += (row.saleProducts || []).length
  }
}
const recoveredSales = new Map()
let recoveredItems = 0
for (const row of readGz('recovered-sales-from-returns.jsonl.gz')) {
  recoveredSales.set(String(row.id), row)
  const cart = row.cart || row.saleProducts || []
  recoveredItems += Array.isArray(cart) ? cart.length : 0
}
const overlap = [...originalSales.keys()].filter((id) => recoveredSales.has(id))
const unionSize = new Set([...originalSales.keys(), ...recoveredSales.keys()]).size

const returnRows = []
for (const bid of bids) {
  for (const row of readGz(`returns-${bid}.jsonl.gz`)) {
    returnRows.push({ ...row, _processing_branch: bid })
  }
}

const products = [...readGz('products.jsonl.gz'), ...readGz('inactive-products.jsonl.gz')]
const suppliers = readGz('suppliers.jsonl.gz')
const customers = readGz('customers.jsonl.gz')

const c = new Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
await c.connect()

let migrationRunId = null
try {
  const run = await c.query(
    `insert into public.migration_runs (
       organization_id, source_system, environment, run_key, status, meta
     ) values ($1,'amar_solution','development',$2,'running',$3::jsonb)
     on conflict (organization_id, source_system, run_key)
     do update set status='running', started_at=timezone('utc', now()), meta=excluded.meta
     returning id`,
    [org, `conflict-audit-${new Date().toISOString().slice(0, 13)}`, JSON.stringify({ phase: 'conflict_audit' })],
  )
  migrationRunId = run.rows[0]?.id
} catch {
  /* support table optional */
}

try {
  const targetSales = (
    await c.query(
      `select s.id, s.client_txn_key, s.invoice_no, s.branch_id, s.grand_total, b.code as branch_code,
              (select count(*)::int from public.sale_items si where si.sale_id=s.id and si.deleted_at is null) as item_count
       from public.sales s
       left join public.branches b on b.id=s.branch_id
       where s.organization_id=$1 and s.deleted_at is null and s.client_txn_key like 'AMAR-S-%'`,
      [org],
    )
  ).rows
  const saleByKey = new Map(targetSales.map((r) => [r.client_txn_key, r]))

  const targetReturns = (
    await c.query(
      `select sr.id, sr.client_txn_key, sr.sale_id, sr.branch_id, sr.total, sr.return_no, sr.reason
       from public.sale_returns sr
       where sr.organization_id=$1 and sr.deleted_at is null and sr.client_txn_key like 'AMAR-R-%'`,
      [org],
    )
  ).rows
  const returnByKey = new Map(targetReturns.map((r) => [r.client_txn_key, r]))

  const counts = {
    products: (
      await c.query(`select count(*)::int c from public.products where organization_id=$1 and deleted_at is null`, [org])
    ).rows[0].c,
    product_variants: (
      await c.query(
        `select count(*)::int c from public.product_variants where organization_id=$1 and deleted_at is null`,
        [org],
      )
    ).rows[0].c,
    customers: (
      await c.query(`select count(*)::int c from public.customers where organization_id=$1 and deleted_at is null`, [org])
    ).rows[0].c,
    suppliers: (
      await c.query(`select count(*)::int c from public.suppliers where organization_id=$1 and deleted_at is null`, [org])
    ).rows[0].c,
    sales: targetSales.length,
    sale_items: (
      await c.query(
        `select count(*)::int c from public.sale_items si
         join public.sales s on s.id=si.sale_id
         where si.organization_id=$1 and si.deleted_at is null and s.client_txn_key like 'AMAR-S-%'`,
        [org],
      )
    ).rows[0].c,
    sale_returns: targetReturns.length,
    product_images: (
      await c.query(
        `select count(*)::int c from public.product_images where organization_id=$1 and deleted_at is null`,
        [org],
      )
    ).rows[0].c,
  }

  // Sales reconciliation
  const salesRecon = []
  let missingSales = 0
  let incompleteItems = 0
  for (const [sid, src] of originalSales) {
    const key = `AMAR-S-${sid}`
    const tgt = saleByKey.get(key)
    const srcItems = (src.saleProducts || []).length
    if (!tgt) {
      missingSales += 1
      addConflict({
        entity_type: 'sale',
        source_identity: sid,
        source_branch: src._file_branch,
        conflict_type: 'SALE_IDENTITY_CONFLICT',
        severity: 'critical',
        field_name: 'client_txn_key',
        source_value: key,
        recommended_resolution: 'Import missing original sale',
        resolution_status: 'UNRESOLVED_CRITICAL',
        evidence_reference: `sales-${src._file_branch}.jsonl.gz`,
      })
      salesRecon.push({
        source_sale_id: sid,
        source_kind: 'original',
        status: 'MISSING_TARGET',
        target_uuid: '',
        source_items: srcItems,
        target_items: 0,
        branch_file: src._file_branch,
        target_branch: '',
      })
      continue
    }
    const status = tgt.item_count < srcItems ? 'INCOMPLETE_ITEMS' : 'MAPPED'
    if (status === 'INCOMPLETE_ITEMS') {
      incompleteItems += 1
      addConflict({
        entity_type: 'sale_item',
        source_identity: sid,
        target_uuid: tgt.id,
        conflict_type: 'SALE_ITEM_CONFLICT',
        severity: 'warning',
        field_name: 'item_count',
        source_value: String(srcItems),
        target_value: String(tgt.item_count),
        recommended_resolution: 'Backfill missing sale items from source',
        resolution_status: 'OPEN',
        evidence_reference: key,
      })
    }
    salesRecon.push({
      source_sale_id: sid,
      source_kind: 'original',
      status,
      target_uuid: tgt.id,
      source_items: srcItems,
      target_items: tgt.item_count,
      branch_file: src._file_branch,
      target_branch: tgt.branch_code || '',
    })
  }
  for (const [sid, src] of recoveredSales) {
    const key = `AMAR-S-${sid}`
    const tgt = saleByKey.get(key)
    const meta = src._migration || {}
    const cart = src.cart || src.saleProducts || []
    const srcItems = Array.isArray(cart) ? cart.length : 0
    if (!tgt) {
      missingSales += 1
      addConflict({
        entity_type: 'sale',
        source_identity: sid,
        source_branch: String(meta.selling_business || ''),
        conflict_type: 'SALE_IDENTITY_CONFLICT',
        severity: 'critical',
        recommended_resolution: 'Import recovered sale',
        resolution_status: 'UNRESOLVED_CRITICAL',
        evidence_reference: 'recovered-sales-from-returns.jsonl.gz',
      })
    }
    salesRecon.push({
      source_sale_id: sid,
      source_kind: 'recovered',
      status: tgt ? 'MAPPED' : 'MISSING_TARGET',
      target_uuid: tgt?.id || '',
      source_items: srcItems,
      target_items: tgt?.item_count || 0,
      branch_file: String(meta.processing_branch || ''),
      target_branch: tgt?.branch_code || '',
    })
  }
  for (const id of overlap) {
    addConflict({
      entity_type: 'sale',
      source_identity: id,
      conflict_type: 'SALE_DUPLICATE_CONFLICT',
      severity: 'warning',
      recommended_resolution: 'Prefer original export payload; recovered supplements only',
      selected_resolution: 'ORIGINAL_PREFERRED',
      resolution_status: 'LEGITIMATE_SOURCE_TARGET_DIFFERENCE',
      resolution_reason: 'Same id in original and recovered sets',
      evidence_reference: 'source-identity-union',
    })
  }

  // Returns reconciliation
  const returnsRecon = []
  const hqInvest = []
  const crossBranch = []
  let linked = 0
  let unlinked = 0
  for (const row of returnRows) {
    const rid = String(row.id)
    const key = `AMAR-R-${rid}`
    const saleSrc = row.sale || {}
    const amarSaleId = saleSrc.id != null ? String(saleSrc.id) : ''
    const tgtRet = returnByKey.get(key)
    const parentKey = amarSaleId ? `AMAR-S-${amarSaleId}` : ''
    const parent = parentKey ? saleByKey.get(parentKey) : null
    const selling = saleSrc.bussiness_id != null ? String(saleSrc.bussiness_id) : row._processing_branch
    let status = 'SOURCE_PARENT_UNAVAILABLE'
    if (tgtRet) {
      status = 'ALREADY_IMPORTED_AND_VERIFIED'
      linked += 1
    } else if (!parent) {
      status = 'SOURCE_PARENT_UNAVAILABLE'
      unlinked += 1
      addConflict({
        entity_type: 'sale_return',
        source_identity: rid,
        source_branch: row._processing_branch,
        conflict_type: 'RETURN_PARENT_CONFLICT',
        severity: 'critical',
        field_name: 'sale_id',
        source_value: parentKey,
        recommended_resolution: 'Recover parent sale then retry return',
        resolution_status: 'UNRESOLVED_CRITICAL',
      })
    } else {
      status = 'READY_TO_IMPORT'
    }
    returnsRecon.push({
      source_return_id: rid,
      processing_branch: row._processing_branch,
      selling_business: selling,
      source_sale_id: amarSaleId,
      status,
      target_uuid: tgtRet?.id || '',
      target_sale_uuid: parent?.id || tgtRet?.sale_id || '',
      invoice_no: row.invoice_no || '',
    })
    hqInvest.push({
      source_return_id: rid,
      export_reporting_branch: row._processing_branch,
      original_selling_branch: selling,
      return_processing_branch: row._processing_branch,
      restocking_branch: '',
      refund_account_branch: '',
      mismatch: selling !== row._processing_branch ? 'Y' : 'N',
    })
    if (selling !== row._processing_branch) {
      crossBranch.push({
        source_return_id: rid,
        processing_branch: row._processing_branch,
        selling_business: selling,
        invoice_no: row.invoice_no || '',
      })
    }
  }

  // Suppliers
  const amarSup = (
    await c.query(
      `select id, barcode, name from public.suppliers
       where organization_id=$1 and deleted_at is null and barcode like 'AMAR-S-%'`,
      [org],
    )
  ).rows
  const mappedSup = new Set(amarSup.map((s) => s.barcode.replace(/^AMAR-S-/, '')))
  const slug = (s) => String(s ?? '').trim().toLowerCase()
  const nameIndex = new Map()
  for (const s of suppliers) {
    const k = slug(s.name)
    if (!nameIndex.has(k)) nameIndex.set(k, [])
    nameIndex.get(k).push(s)
  }
  const supplierRecon = []
  for (const s of suppliers) {
    const mapped = mappedSup.has(String(s.id))
    const dupes = nameIndex.get(slug(s.name)) || []
    let status = mapped ? 'MAPPED' : 'MISSING'
    let resolution = ''
    if (!mapped && dupes.length > 1) {
      status = 'SOURCE_NAME_DUPLICATE'
      resolution = 'Likely consolidated by name during import'
      addConflict({
        entity_type: 'supplier',
        source_identity: String(s.id),
        conflict_type: 'SUPPLIER_MISSING',
        severity: 'warning',
        field_name: 'name',
        source_value: s.name,
        recommended_resolution: 'Verify whether duplicate name was intentionally merged',
        selected_resolution: 'KEEP_CONSOLIDATED_IF_SAME_PARTY',
        resolution_status: 'REQUIRES_BUSINESS_REVIEW',
        evidence_reference: 'suppliers.jsonl.gz',
      })
    } else if (!mapped) {
      addConflict({
        entity_type: 'supplier',
        source_identity: String(s.id),
        conflict_type: 'SUPPLIER_MISSING',
        severity: 'warning',
        recommended_resolution: 'Insert missing supplier if distinct',
        resolution_status: 'OPEN',
      })
    }
    supplierRecon.push({
      source_id: s.id,
      name: s.name,
      status,
      resolution,
      target_barcode: mapped ? `AMAR-S-${s.id}` : '',
    })
  }

  // Variants
  let sourceVariants = 0
  let productsWithoutVariants = 0
  for (const p of products) {
    const vs = p.variants || []
    if (!vs.length) productsWithoutVariants += 1
    sourceVariants += vs.length
  }
  if (counts.product_variants !== sourceVariants) {
    addConflict({
      entity_type: 'product_variant',
      conflict_type: 'VARIANT_COUNT_CONFLICT',
      severity: 'info',
      field_name: 'count',
      source_value: String(sourceVariants),
      target_value: String(counts.product_variants),
      recommended_resolution: 'Keep Mahi default variants when source product has zero variants',
      selected_resolution: 'PRESERVE_TARGET_DEFAULT_VARIANTS',
      resolution_reason: `source_products_without_variants=${productsWithoutVariants}`,
      resolution_status: 'LEGITIMATE_SOURCE_TARGET_DIFFERENCE',
      evidence_reference: 'products.jsonl.gz + inactive-products.jsonl.gz',
    })
  }

  // Persist migration_errors for unresolved critical
  const critical = conflicts.filter((x) => x.resolution_status === 'UNRESOLVED_CRITICAL')
  if (migrationRunId) {
    for (const err of critical.slice(0, 5000)) {
      try {
        await c.query(
          `insert into public.migration_errors (
             organization_id, source_system, migration_run_id, phase, entity_type,
             source_record_id, error_code, message, payload
           ) values ($1,'amar_solution',$2,'conflict_audit',$3,$4,$5,$6,$7::jsonb)`,
          [
            org,
            migrationRunId,
            err.entity_type,
            err.source_identity,
            err.conflict_type,
            err.recommended_resolution || err.conflict_type,
            JSON.stringify(err),
          ],
        )
      } catch {
        break
      }
    }
    await c.query(
      `update public.migration_runs set status='completed', finished_at=timezone('utc', now()),
         meta = coalesce(meta,'{}'::jsonb) || $2::jsonb where id=$1`,
      [migrationRunId, JSON.stringify({ conflicts: conflicts.length, critical: critical.length })],
    )
  }

  writeCsv(
    `${priv}all-sales-reconciliation.csv`,
    [
      'source_sale_id',
      'source_kind',
      'status',
      'target_uuid',
      'source_items',
      'target_items',
      'branch_file',
      'target_branch',
    ],
    salesRecon,
  )
  writeCsv(
    `${priv}all-returns-reconciliation.csv`,
    [
      'source_return_id',
      'processing_branch',
      'selling_business',
      'source_sale_id',
      'status',
      'target_uuid',
      'target_sale_uuid',
      'invoice_no',
    ],
    returnsRecon,
  )
  writeCsv(
    `${priv}unresolved-return-links.csv`,
    [
      'source_return_id',
      'processing_branch',
      'selling_business',
      'source_sale_id',
      'status',
      'target_uuid',
      'target_sale_uuid',
      'invoice_no',
    ],
    returnsRecon.filter((r) => r.status === 'SOURCE_PARENT_UNAVAILABLE' || r.status === 'READY_TO_IMPORT'),
  )
  writeCsv(
    `${priv}hq-return-investigation.csv`,
    [
      'source_return_id',
      'export_reporting_branch',
      'original_selling_branch',
      'return_processing_branch',
      'restocking_branch',
      'refund_account_branch',
      'mismatch',
    ],
    hqInvest,
  )
  writeCsv(
    `${priv}cross-branch-return-audit.csv`,
    ['source_return_id', 'processing_branch', 'selling_business', 'invoice_no'],
    crossBranch,
  )
  writeCsv(
    `${priv}branch-conflicts.csv`,
    ['source_return_id', 'processing_branch', 'selling_business', 'invoice_no'],
    crossBranch,
  )
  writeCsv(
    `${priv}all-supplier-reconciliation.csv`,
    ['source_id', 'name', 'status', 'resolution', 'target_barcode'],
    supplierRecon,
  )
  writeCsv(
    `${priv}complete-conflict-register.csv`,
    [
      'conflict_id',
      'entity_type',
      'source_identity',
      'source_branch',
      'target_uuid',
      'target_branch',
      'field_name',
      'source_value',
      'target_value',
      'conflict_type',
      'severity',
      'recommended_resolution',
      'selected_resolution',
      'resolution_reason',
      'evidence_reference',
      'resolution_status',
    ],
    conflicts,
  )
  writeCsv(
    `${priv}resolved-conflicts.csv`,
    [
      'conflict_id',
      'entity_type',
      'source_identity',
      'conflict_type',
      'selected_resolution',
      'resolution_status',
      'resolution_reason',
    ],
    conflicts.filter((x) =>
      ['AUTO_RESOLVED', 'RESOLVED_WITH_VERIFIED_SOURCE', 'RESOLVED_WITH_EXISTING_TARGET', 'LEGITIMATE_SOURCE_TARGET_DIFFERENCE'].includes(
        x.resolution_status,
      ),
    ),
  )
  writeCsv(
    `${priv}unresolved-conflicts.csv`,
    [
      'conflict_id',
      'entity_type',
      'source_identity',
      'conflict_type',
      'severity',
      'resolution_status',
      'recommended_resolution',
    ],
    conflicts.filter((x) =>
      ['OPEN', 'UNRESOLVED_CRITICAL', 'REQUIRES_BUSINESS_REVIEW'].includes(x.resolution_status),
    ),
  )

  const summary = {
    organization_id: org,
    source: {
      original_sales: originalSales.size,
      recovered_sales: recoveredSales.size,
      overlap: overlap.length,
      union_sales: unionSize,
      original_items: originalItems,
      recovered_items_est: recoveredItems,
      returns: returnRows.length,
      products: products.length,
      source_variants: sourceVariants,
      products_without_variants: productsWithoutVariants,
      customers: customers.length,
      suppliers: suppliers.length,
    },
    target: counts,
    sales: { missingSales, incompleteItems },
    returns: {
      linked_or_imported: linked,
      parent_unavailable: unlinked,
      ready_or_open: returnsRecon.filter((r) => r.status === 'READY_TO_IMPORT').length,
      cross_branch: crossBranch.length,
    },
    conflicts: {
      total: conflicts.length,
      critical: critical.length,
      by_type: conflicts.reduce((acc, x) => {
        acc[x.conflict_type] = (acc[x.conflict_type] || 0) + 1
        return acc
      }, {}),
    },
    branch_map_codes: Object.fromEntries(
      Object.entries(branchMap).map(([k, v]) => [k, v.target_code]),
    ),
  }
  fs.writeFileSync(`${priv}final-migration-summary.json`, JSON.stringify(summary, null, 2))
  fs.writeFileSync(`${reports}conflict-audit-summary.json`, JSON.stringify(summary, null, 2))
  console.log(JSON.stringify(summary))
} finally {
  await c.end()
}
