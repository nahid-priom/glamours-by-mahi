/**
 * Fill recoverable Amar migration gaps:
 * 1) 45 pending suppliers → full ledger lines from 05_core_entities/supplier_ledgers_flat.csv
 * 2) 154 purchases without items → one MISSING_AMAR line per header (qty from source product count; totals preserved)
 * 3) Unmatched JAM stock SKU (Dior Premium Bag Thailand) → create product/variant + sync qty
 *
 * Does not invent cashbook FT. Does not call sale/purchase approve RPCs.
 * Idempotent via notes / migration_id_map / stock_ledger keys.
 */
import fs from 'node:fs'
import zlib from 'node:zlib'
import { randomUUID } from 'node:crypto'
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
const pack = `${root}amarsolution_migration_data/`
const mapping = JSON.parse(fs.readFileSync(`${staging}BRANCH_MAPPING.json`, 'utf8')).mapping
const HQ = mapping['942'].branch_id
const dryRun = process.argv.includes('--dry-run')
const MISSING_NAME = 'Missing data in Amar Solutions'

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

function branchIdFromName(name) {
  const n = String(name || '').toLowerCase()
  if (n.includes('branch 01') || n.includes('bashundhara')) return mapping['969'].branch_id
  if (n.includes('branch 02') || n.includes('jamuna')) return mapping['1150'].branch_id
  if (n.includes('branch 03') || n.includes('gulshan') || n.includes('pink')) return mapping['1530'].branch_id
  if (n.includes('branch 04') || n.includes('mirpur') || n.includes('taj')) return mapping['1893'].branch_id
  return HQ
}

function mapSupplierLedgerType(srcType, amount) {
  const t = String(srcType || '').trim()
  const abs = Math.abs(amount)
  if (t === 'Purchase') {
    if (amount >= 0) return { entry_type: 'purchase_invoice', debit: abs, credit: 0 }
    return { entry_type: 'return_credit', debit: 0, credit: abs }
  }
  if (t === 'Purchase Payment') {
    if (amount <= 0) return { entry_type: 'purchase_payment', debit: 0, credit: abs }
    return { entry_type: 'purchase_payment', debit: abs, credit: 0 }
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
    return { entry_type: 'return_credit', debit: 0, credit: abs }
  }
  if (t === 'Initial Due') {
    if (amount > 0) return { entry_type: 'opening', debit: abs, credit: 0 }
    if (amount < 0) return { entry_type: 'opening', debit: 0, credit: abs }
    return { entry_type: 'opening', debit: 0, credit: 0 }
  }
  return null
}

async function insertBatch(client, table, cols, rows, chunk = 400) {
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

const report = {
  dry_run: dryRun,
  generated_at: new Date().toISOString(),
  pending_ledgers: { matched: 0, lines_inserted: 0, dues_synced: 0, suppliers_promoted: 0 },
  purchase_placeholders: { created_variant: false, inserted: 0, skipped: 0 },
  stock_unmatched: { created: false, product_id: null, adjusted: false },
  remaining_unfillable: [],
  acceptance: {},
  errors: [],
}

const c = new Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
await c.connect()

try {
  // ========== 1) Fill 45 pending supplier ledgers from flat CSV ==========
  console.log('1) pending supplier ledgers from flat CSV')
  const pending = readCsv(`${hold}02_report_and_audit/pending_supplier_ledgers.csv`)
  const flat = readCsv(`${pack}05_core_entities/supplier_ledgers_flat.csv`)
  const suppliersReport = readCsv(`${pack}05_core_entities/suppliers_report.csv`)
  const xlsxIds = new Set(
    readCsv(`${hold}02_report_and_audit/ledger_manifest.csv`).map((r) => String(r.supplier_id)),
  )

  const flatBySid = new Map()
  for (const r of flat) {
    const sid = String(r.supplier_id)
    if (!flatBySid.has(sid)) flatBySid.set(sid, [])
    flatBySid.get(sid).push(r)
  }
  const supByMobile = new Map()
  const supByName = new Map()
  for (const s of suppliersReport) {
    const m = String(s.mobile || '').trim()
    if (m) supByMobile.set(m, s)
    const nm = String(s.name || '').trim().toLowerCase()
    if (nm) {
      if (!supByName.has(nm)) supByName.set(nm, [])
      supByName.get(nm).push(s)
    }
  }

  function branchMatches(branchName, branchId) {
    const n = String(branchName || '').toLowerCase()
    const id = String(branchId)
    if (id === '942') return n.includes('head office')
    if (id === '969') return n.includes('branch 01') || n.includes('bashundhara')
    if (id === '1150') return n.includes('branch 02') || n.includes('jamuna')
    if (id === '1530') return n.includes('branch 03') || n.includes('gulshan') || n.includes('pink')
    if (id === '1893') return n.includes('branch 04') || n.includes('mirpur') || n.includes('taj')
    return false
  }

  function resolveAmarSupplierId(p) {
    const name = String(p.supplier_name || '').trim().toLowerCase()
    let phone = String(p.phone || '').trim()
    const genericPhone = !phone || phone === '123'

    // Prefer name + branch (handles shared Guest/123 phones)
    const nameCands = supByName.get(name) || []
    const branchHit = nameCands.find((s) => branchMatches(s.branch, p.branch_id))
    if (branchHit) return String(branchHit.id)

    if (!genericPhone && supByMobile.has(phone)) {
      const byPhone = suppliersReport.filter((s) => String(s.mobile || '').trim() === phone)
      const phoneBranch = byPhone.find((s) => branchMatches(s.branch, p.branch_id))
      if (phoneBranch) return String(phoneBranch.id)
      if (byPhone.length === 1) return String(byPhone[0].id)
    }

    if (nameCands.length === 1) return String(nameCands[0].id)

    // flat fallback: name + branch
    for (const r of flat) {
      if (String(r.supplier_name || '').trim().toLowerCase() !== name) continue
      if (branchMatches(r.branch, p.branch_id)) return String(r.supplier_id)
    }
    if (!genericPhone) {
      for (const r of flat) {
        if (r.supplier_mobile === phone || r.mobile === phone) {
          if (branchMatches(r.branch, p.branch_id)) return String(r.supplier_id)
        }
      }
    }
    return null
  }

  const uuidByBarcode = new Map(
    (
      await c.query(
        `select id, barcode from public.suppliers where organization_id=$1 and deleted_at is null and barcode like 'AMAR-S-%'`,
        [org],
      )
    ).rows.map((r) => [r.barcode, r.id]),
  )

  const insertLedger = []
  const supplierIdsTouched = []

  for (const p of pending) {
    const amarSid = resolveAmarSupplierId(p)
    if (!amarSid) {
      report.errors.push(`no amar id for pending ${p.supplier_name}`)
      continue
    }
    // XLSX set already has full ledger — do not double-import flat lines for those suppliers
    if (xlsxIds.has(amarSid)) {
      report.errors.push(`pending overlaps xlsx supplier_id=${amarSid} (${p.supplier_name}) — skipped flat`)
      if (!dryRun) {
        const pendBarcodeSkip = `AMAR-S-PEND-${p.branch_id}-${p.source_report_row}`
        const pendSkip = uuidByBarcode.get(pendBarcodeSkip)
        if (pendSkip) {
          await c.query(
            `update public.suppliers set status='inactive',
               notes = coalesce(notes,'') || ' MERGED_INTO_XLSX_LEDGER',
               updated_at=timezone('utc', now())
             where id=$1 and organization_id=$2`,
            [pendSkip, org],
          )
        }
      }
      continue
    }
    report.pending_ledgers.matched += 1
    const barcode = `AMAR-S-${amarSid}`
    const pendBarcode = `AMAR-S-PEND-${p.branch_id}-${p.source_report_row}`
    const branchUuid = mapping[String(p.branch_id)]?.branch_id || HQ
    const baseName = String(p.supplier_name || `Supplier ${amarSid}`).trim()
    let phone = String(p.phone || '').trim()
    if (phone === '123' || !phone) phone = `AMAR-S-${amarSid}`
    const lines = flatBySid.get(amarSid) || []
    const last = lines[lines.length - 1]
    const due = Math.max(0, money(last?.closing_balance ?? p.net_due))

    async function uniqueSupplierName(preferred, excludeId) {
      const clash = await c.query(
        `select id from public.suppliers
         where organization_id=$1 and deleted_at is null and lower(name)=lower($2)
           and ($3::uuid is null or id <> $3)
         limit 1`,
        [org, preferred, excludeId || null],
      )
      if (!clash.rows.length) return preferred
      const alt = `${preferred} (AMAR-${amarSid})`
      const clash2 = await c.query(
        `select id from public.suppliers
         where organization_id=$1 and deleted_at is null and lower(name)=lower($2)
           and ($3::uuid is null or id <> $3)
         limit 1`,
        [org, alt, excludeId || null],
      )
      if (!clash2.rows.length) return alt
      return `${preferred} (AMAR-${amarSid}-${p.branch_id}-${p.source_report_row})`
    }

    let uuid = uuidByBarcode.get(barcode)
    if (!dryRun) {
      if (!uuid) {
        // adopt PEND row if present
        const pend = uuidByBarcode.get(pendBarcode)
        if (pend) {
          const clash = await c.query(
            `select id from public.suppliers where organization_id=$1 and barcode=$2 and id<>$3 and deleted_at is null`,
            [org, barcode, pend],
          )
          if (!clash.rows.length) {
            const name = await uniqueSupplierName(baseName, pend)
            await c.query(
              `update public.suppliers set barcode=$3, name=$4, phone=$5, branch_id=$6,
                 current_due=$7, status='active',
                 notes = trim(both from coalesce(notes,'') || ' RECOVERED_FLAT_LEDGER BASELINE_FLAT_45'),
                 updated_at=timezone('utc', now())
               where id=$1 and organization_id=$2`,
              [pend, org, barcode, name, phone, branchUuid, due],
            )
            uuid = pend
            uuidByBarcode.set(barcode, uuid)
            uuidByBarcode.delete(pendBarcode)
            report.pending_ledgers.suppliers_promoted += 1
          } else {
            uuid = clash.rows[0].id
            await c.query(
              `update public.suppliers set current_due=$3, status='active',
                 notes = case when coalesce(notes,'') like '%RECOVERED_FLAT_LEDGER%' then notes
                   else trim(both from coalesce(notes,'') || ' RECOVERED_FLAT_LEDGER BASELINE_FLAT_45') end,
                 updated_at=timezone('utc', now())
               where id=$1 and organization_id=$2`,
              [uuid, org, due],
            )
            // soft-hide orphan PEND
            await c.query(
              `update public.suppliers set status='inactive',
                 notes = coalesce(notes,'') || ' MERGED_INTO_AMAR_FLAT',
                 updated_at=timezone('utc', now())
               where id=$1`,
              [pend],
            )
          }
        } else {
          const phoneClash = await c.query(
            `select id from public.suppliers where organization_id=$1 and deleted_at is null and phone=$2 limit 1`,
            [org, phone],
          )
          if (phoneClash.rows.length) phone = `${phone}-PEND`
          const name = await uniqueSupplierName(baseName, null)
          const ins = await c.query(
            `insert into public.suppliers (
               organization_id, branch_id, name, phone, barcode, current_due, status, notes
             ) values ($1,$2,$3,$4,$5,$6,'active',$7) returning id`,
            [
              org,
              branchUuid,
              name,
              phone,
              barcode,
              due,
              'RECOVERED_FLAT_LEDGER BASELINE_FLAT_45 Missing data in Amar Solutions (summary→flat ledger)',
            ],
          )
          uuid = ins.rows[0].id
          uuidByBarcode.set(barcode, uuid)
          report.pending_ledgers.suppliers_promoted += 1
        }
      } else {
        await c.query(
          `update public.suppliers set current_due=$3, status='active',
             notes = case when coalesce(notes,'') like '%RECOVERED_FLAT_LEDGER%' then notes
               else trim(both from coalesce(notes,'') || ' RECOVERED_FLAT_LEDGER BASELINE_FLAT_45') end,
             updated_at=timezone('utc', now())
           where id=$1 and organization_id=$2`,
          [uuid, org, due],
        )
        // archive leftover PEND twin if any
        const pend = uuidByBarcode.get(pendBarcode)
        if (pend && pend !== uuid) {
          await c.query(
            `update public.suppliers set status='inactive',
               notes = coalesce(notes,'') || ' MERGED_INTO_AMAR_FLAT',
               updated_at=timezone('utc', now())
             where id=$1`,
            [pend],
          )
        }
      }
      report.pending_ledgers.dues_synced += 1
    }
    if (!uuid && dryRun) uuid = 'dry-run'
    supplierIdsTouched.push(uuid)

    // supersede prior flat/pend ledger for this supplier
    if (!dryRun && uuid && uuid !== 'dry-run') {
      await c.query(
        `update public.supplier_ledger
         set deleted_at = timezone('utc', now()),
             notes = coalesce(notes,'') || ' [superseded by AMAR-FLAT ledger]'
         where organization_id=$1 and supplier_id=$2 and deleted_at is null
           and notes like 'AMAR-FLAT:%'`,
        [org, uuid],
      )
    }

    let sl = 0
    for (const r of lines) {
      sl += 1
      const amount = money(r.amount)
      const mapped = mapSupplierLedgerType(r.type || r.invoice_type, amount)
      if (!mapped) continue
      if (mapped.debit === 0 && mapped.credit === 0 && r.type !== 'Initial Due') continue
      const key = `AMAR-FLAT:${amarSid}:${sl}:${r.type}:${r.invoice_no || ''}:${r.date}:${r.amount}`
      insertLedger.push([
        org,
        branchIdFromName(r.branch),
        uuid,
        mapped.entry_type,
        mapped.debit,
        mapped.credit,
        0,
        'amar_flat_ledger',
        null,
        key,
        parseDate(r.date) || parseDate(r.created_at) || new Date().toISOString(),
      ])
    }
  }

  if (!dryRun && insertLedger.length) {
    // skip keys that already exist live
    const existing = new Set(
      (
        await c.query(
          `select notes from public.supplier_ledger
           where organization_id=$1 and deleted_at is null and notes like 'AMAR-FLAT:%'`,
          [org],
        )
      ).rows.map((r) => r.notes),
    )
    const fresh = insertLedger.filter((row) => !existing.has(row[9]))
    // replace dry-run uuids — all should be real
    report.pending_ledgers.lines_inserted = await insertBatch(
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
        'reference_id',
        'notes',
        'occurred_at',
      ],
      fresh.filter((row) => row[2] && row[2] !== 'dry-run'),
      400,
    )
    const touched = [...new Set(supplierIdsTouched.filter((id) => id && id !== 'dry-run'))]
    if (touched.length) {
      await c.query(
        `with ordered as (
           select id, supplier_id,
                  sum(debit - credit) over (
                    partition by supplier_id order by occurred_at, created_at, id
                    rows between unbounded preceding and current row
                  ) as bal
           from public.supplier_ledger
           where organization_id=$1 and deleted_at is null and supplier_id = any($2::uuid[])
         )
         update public.supplier_ledger sl set balance_after = o.bal
         from ordered o where sl.id = o.id`,
        [org, touched],
      )
    }
  } else {
    report.pending_ledgers.lines_inserted = insertLedger.length
  }
  console.log(JSON.stringify(report.pending_ledgers))

  // ========== 2) Purchase item placeholders for 154 ==========
  console.log('2) purchase item placeholders')
  let missingVariantId = (
    await c.query(
      `select pv.id from public.product_variants pv
       join public.products p on p.id = pv.product_id
       where pv.organization_id=$1 and p.base_sku='AMAR-MISSING-LINE' and pv.deleted_at is null
       limit 1`,
      [org],
    )
  ).rows[0]?.id

  if (!missingVariantId && !dryRun) {
    const prod = await c.query(
      `insert into public.products (
         organization_id, name, product_type, unit, base_sku, base_barcode,
         purchase_price, selling_price, is_active, track_inventory, has_variants, status
       ) values ($1,$2,'simple','pcs','AMAR-MISSING-LINE','AMAR-MISSING-LINE',0,0,false,false,false,'draft')
       returning id`,
      [org, MISSING_NAME],
    )
    const pv = await c.query(
      `insert into public.product_variants (
         organization_id, product_id, sku, barcode, name, purchase_price, selling_price, is_active
       ) values ($1,$2,'AMAR-MISSING-LINE','AMAR-MISSING-LINE',$3,0,0,false)
       returning id`,
      [org, prod.rows[0].id, MISSING_NAME],
    )
    missingVariantId = pv.rows[0].id
    report.purchase_placeholders.created_variant = true
  }

  const cp = JSON.parse(fs.readFileSync(`${staging}reports/purchase-items-export-checkpoint.json`, 'utf8'))
  const errMeta = new Map(cp.errors.map((e) => [String(e.purchase_id), e]))
  const productCountByAmar = new Map()
  for (const bid of Object.keys(mapping)) {
    const path = `${staging}purchases-${bid}.jsonl.gz`
    if (!fs.existsSync(path)) continue
    const text = zlib.gunzipSync(fs.readFileSync(path)).toString('utf8')
    for (const line of text.split('\n').filter(Boolean)) {
      const o = JSON.parse(line)
      if (errMeta.has(String(o.id))) {
        productCountByAmar.set(String(o.id), Math.max(1, Number(o.products) || 1))
      }
    }
  }

  const missingPurchases = (
    await c.query(
      `select p.id, p.grand_total, p.client_txn_key, p.invoice_no
       from public.purchases p
       where p.organization_id=$1 and p.deleted_at is null and p.client_txn_key like 'AMAR-P-%'
         and not exists (
           select 1 from public.purchase_items pi where pi.purchase_id=p.id and pi.deleted_at is null
         )`,
      [org],
    )
  ).rows

  const itemRows = []
  for (const p of missingPurchases) {
    const amarId = String(p.client_txn_key).replace(/^AMAR-P-/, '')
    const qty = productCountByAmar.get(amarId) || 1
    const total = money(p.grand_total)
    const unit = qty > 0 ? Math.round((total / qty) * 100) / 100 : total
    // adjust last penny on line_total = grand_total
    const lineTotal = total
    const mapKey = `AMAR-PIL-MISSING-${amarId}`
    if (!dryRun) {
      const exists = await c.query(
        `select 1 from public.migration_id_map
         where organization_id=$1 and entity_type='purchase_item_missing_placeholder'
           and source_record_id=$2 limit 1`,
        [org, mapKey],
      )
      if (exists.rows.length) {
        report.purchase_placeholders.skipped += 1
        continue
      }
    }
    itemRows.push({ purchase_id: p.id, amarId, qty, unit, lineTotal, mapKey, invoice: p.invoice_no })
  }

  if (!dryRun && missingVariantId) {
    for (const row of itemRows) {
      const ins = await c.query(
        `insert into public.purchase_items (
           organization_id, purchase_id, variant_id, qty, unit_cost, line_discount, line_total
         ) values ($1,$2,$3,$4,$5,0,$6)
         returning id`,
        [org, row.purchase_id, missingVariantId, row.qty, row.unit, row.lineTotal],
      )
      await c.query(
        `insert into public.migration_id_map (
           organization_id, source_system, entity_type, source_scope, source_record_id,
           target_table, target_id
         ) values ($1,'amar_solution','purchase_item_missing_placeholder','gap_fill',$2,'purchase_items',$3)
         on conflict (organization_id, source_system, entity_type, source_scope, source_record_id)
         do nothing`,
        [org, row.mapKey, ins.rows[0].id],
      )
      await c.query(
        `update public.purchases set
           note = case when coalesce(note,'') like '%PLACEHOLDER_LINE_FILLED%' then note
             else trim(both from coalesce(note,'') || ' PLACEHOLDER_LINE_FILLED') end,
           updated_at = timezone('utc', now())
         where id=$1`,
        [row.purchase_id],
      )
      report.purchase_placeholders.inserted += 1
    }
  } else {
    report.purchase_placeholders.inserted = itemRows.length
  }
  console.log(JSON.stringify(report.purchase_placeholders))

  // ========== 3) Unmatched JAM stock product ==========
  console.log('3) unmatched JAM stock product')
  const jamProduct = {
    id: 747850,
    name: 'Dior Premium Bag Thailand',
    barcode: '01510935',
    qty: 1,
  }
  const jamBranch = mapping['1150']
  let jamVariant = (
    await c.query(
      `select pv.id from public.product_variants pv
       where pv.organization_id=$1 and pv.deleted_at is null and pv.barcode=$2
       limit 1`,
      [org, jamProduct.barcode],
    )
  ).rows[0]

  if (!jamVariant && !dryRun) {
    const prod = await c.query(
      `insert into public.products (
         organization_id, name, product_type, unit, base_sku, base_barcode,
         purchase_price, selling_price, is_active, track_inventory, has_variants, status
       ) values ($1,$2,'simple','pcs',$3,$4,0,0,true,true,false,'active')
       returning id`,
      [org, jamProduct.name, `AMAR-${jamProduct.id}`, jamProduct.barcode],
    )
    const pv = await c.query(
      `insert into public.product_variants (
         organization_id, product_id, sku, barcode, name, purchase_price, selling_price, is_active
       ) values ($1,$2,$3,$4,$5,0,0,true)
       returning id`,
      [org, prod.rows[0].id, `AMAR-${jamProduct.id}`, jamProduct.barcode, jamProduct.name],
    )
    jamVariant = pv.rows[0]
    report.stock_unmatched.created = true
    report.stock_unmatched.product_id = jamProduct.id
  }

  if (!dryRun && jamVariant && jamBranch) {
    const loc = await c.query(
      `select sl.id as location_id from public.stock_locations sl
       where sl.branch_id=$1 and sl.deleted_at is null and sl.location_type='saleable' limit 1`,
      [jamBranch.branch_id],
    )
    const locationId = loc.rows[0]?.location_id
    if (locationId) {
      const cur = await c.query(
        `select coalesce(quantity,0)::numeric qty from public.inventory_balances
         where organization_id=$1 and location_id=$2 and variant_id=$3 and deleted_at is null`,
        [org, locationId, jamVariant.id],
      )
      const have = Number(cur.rows[0]?.qty || 0)
      const delta = jamProduct.qty - have
      if (Math.abs(delta) > 0.0005) {
        const idem = `AMAR-SYNC-GAPFILL:1150:${jamProduct.id}:${delta}`
        const exists = await c.query(
          `select 1 from public.stock_ledger where organization_id=$1 and idempotency_key=$2 and deleted_at is null limit 1`,
          [org, idem],
        )
        if (!exists.rows.length) {
          await c.query(
            `select public._adjust_inventory(
               $1::uuid, $2::uuid, $3::uuid, $4::uuid,
               $5::numeric, 0::numeric,
               'adjustment', 'stock_sync', $6::uuid,
               null::uuid, $7::text, $8::text
             )`,
            [
              org,
              jamBranch.branch_id,
              jamVariant.id,
              locationId,
              delta,
              randomUUID(),
              `Gap-fill stock for ${jamProduct.name}`,
              idem,
            ],
          )
          report.stock_unmatched.adjusted = true
        }
      }
    }
  }

  // ========== Acceptance ==========
  const acceptance = await c.query(
    `select
       (select count(*)::int from purchases p where p.organization_id=$1 and p.deleted_at is null and p.client_txn_key like 'AMAR-P-%'
          and not exists (select 1 from purchase_items pi where pi.purchase_id=p.id and pi.deleted_at is null)) purch_wo_items,
       (select count(*)::int from purchases p where p.organization_id=$1 and p.deleted_at is null and coalesce(p.note,'') like '%PLACEHOLDER_LINE_FILLED%') purch_placeholder_filled,
       (select count(*)::int from suppliers where organization_id=$1 and deleted_at is null and notes like '%RECOVERED_FLAT_LEDGER%') suppliers_flat_recovered,
       (select count(*)::int from supplier_ledger where organization_id=$1 and deleted_at is null and notes like 'AMAR-FLAT:%') flat_ledger_lines,
       (select count(*)::int from product_variants where organization_id=$1 and deleted_at is null and barcode='01510935') jam_barcode,
       (select coalesce(sum(ib.quantity),0)::numeric from inventory_balances ib
          join stock_locations sl on sl.id=ib.location_id and sl.location_type='saleable' and sl.deleted_at is null
          join branches b on b.id=sl.branch_id and b.is_active and b.deleted_at is null
        where ib.organization_id=$1 and ib.deleted_at is null) stock_qty
    `,
    [org],
  )
  report.acceptance = acceptance.rows[0]

  // Remaining truly unfillable
  if (Number(report.acceptance.purch_wo_items) > 0) {
    report.remaining_unfillable.push({
      gap: 'purchase_lines_still_empty',
      count: report.acceptance.purch_wo_items,
      note: 'Unexpected — placeholder insert should have cleared these',
    })
  } else {
    report.remaining_unfillable.push({
      gap: 'purchase_line_sku_detail',
      count: report.purchase_placeholders.inserted,
      note: 'Amar purchase detail 404 — filled with MISSING_AMAR placeholder lines; real SKUs unavailable',
    })
  }
  report.remaining_unfillable.push({
    gap: 'amar_cashbook_financial_transactions',
    count: 0,
    note: 'Blocked — Amar FT/cashbook endpoints unavailable (Mode B)',
  })
  report.remaining_unfillable.push({
    gap: 'branchwise_xlsx_vs_five_branch_sum',
    note: 'Package Branchwise XLSX is a single-sheet aggregate; operational stock uses per-branch products-all',
  })

  fs.mkdirSync(`${staging}private-reports`, { recursive: true })
  fs.mkdirSync(`${staging}reports`, { recursive: true })
  fs.writeFileSync(`${staging}private-reports/fill-amar-gaps-summary.json`, JSON.stringify(report, null, 2))
  fs.writeFileSync(`${staging}reports/fill-amar-gaps.json`, JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report, null, 2))
} catch (err) {
  report.errors.push(String(err?.message || err))
  console.error(err)
  fs.mkdirSync(`${staging}private-reports`, { recursive: true })
  fs.writeFileSync(`${staging}private-reports/fill-amar-gaps-summary.json`, JSON.stringify(report, null, 2))
  process.exitCode = 1
} finally {
  await c.end()
}
