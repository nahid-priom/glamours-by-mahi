#!/usr/bin/env node
/**
 * Deterministic Public-50 product selector (read-only).
 * If reports/public-50/selected-products.json already has exactly 50 IDs, validate only.
 */
import crypto from 'node:crypto'
import {
  categorizeLabel,
  createPool,
  organizationId,
  readJson,
  writeCsv,
  writeJson,
} from './lib/env.mjs'
import { captureIntegrityBaseline } from './lib/integrity.mjs'

const TARGET = 50
const PER_BUCKET_CAP = 14

async function loadCandidates(pool) {
  const { rows } = await pool.query(
    `
    WITH stock AS (
      SELECT pv.product_id,
             sum(greatest(coalesce(ib.quantity, 0) - coalesce(ib.qty_reserved, 0), 0)) AS available
      FROM product_variants pv
      JOIN inventory_balances ib
        ON ib.variant_id = pv.id AND ib.deleted_at IS NULL
      JOIN stock_locations sl
        ON sl.id = ib.location_id AND sl.deleted_at IS NULL AND sl.is_active = true
      WHERE pv.organization_id = $1
        AND pv.deleted_at IS NULL
        AND pv.is_active = true
      GROUP BY pv.product_id
      HAVING sum(greatest(coalesce(ib.quantity, 0) - coalesce(ib.qty_reserved, 0), 0)) > 0
    ),
    covers AS (
      SELECT DISTINCT ON (pi.product_id)
        pi.product_id,
        pi.id AS image_id,
        pi.storage_path,
        pi.metadata
      FROM product_images pi
      WHERE pi.organization_id = $1
        AND pi.deleted_at IS NULL
        AND pi.variant_id IS NULL
        AND nullif(pi.storage_path, '') IS NOT NULL
        AND pi.storage_path NOT ILIKE '%nopic%'
      ORDER BY pi.product_id,
               CASE WHEN pi.is_cover THEN 0 ELSE 1 END,
               pi.sort_order ASC NULLS LAST,
               pi.created_at ASC
    )
    SELECT
      p.id AS product_id,
      p.base_sku,
      p.name,
      p.category_id,
      c.name AS category_name,
      p.selling_price,
      st.available::float AS available_stock,
      cov.image_id,
      cov.storage_path,
      cov.metadata,
      CASE WHEN p.base_sku ILIKE 'AMAR-%' THEN true ELSE false END AS is_amar_sku
    FROM products p
    JOIN stock st ON st.product_id = p.id
    JOIN covers cov ON cov.product_id = p.id
    LEFT JOIN categories c ON c.id = p.category_id
    WHERE p.organization_id = $1
      AND p.deleted_at IS NULL
      AND p.is_active = true
      AND p.category_id IS NOT NULL
    ORDER BY p.selling_price DESC NULLS LAST, st.available DESC, p.name ASC
    `,
    [organizationId],
  )
  return rows
}

function sourceHash(storagePath, metadata) {
  const sourceUrl =
    metadata && typeof metadata === 'object' && metadata.source_url
      ? String(metadata.source_url)
      : ''
  return crypto
    .createHash('sha256')
    .update(`${storagePath}|${sourceUrl}`)
    .digest('hex')
}

function scoreRow(row) {
  let score = 0
  score += Math.min(Number(row.available_stock) || 0, 50)
  score += Math.min(Number(row.selling_price) || 0, 5000) / 100
  if (row.is_amar_sku) score += 25
  if (row.storage_path?.includes('amar-cover')) score += 15
  return score
}

function selectBalanced(candidates) {
  const byHash = new Map()
  const excluded = []
  const unique = []

  for (const row of candidates) {
    const hash = sourceHash(row.storage_path, row.metadata)
    const bucket = categorizeLabel(row.category_name)
    const enriched = {
      ...row,
      source_hash: hash,
      category_bucket: bucket,
      score: scoreRow(row),
    }
    if (byHash.has(hash)) {
      excluded.push({
        ...enriched,
        exclude_reason: `duplicate_source_hash_of_${byHash.get(hash)}`,
      })
      continue
    }
    byHash.set(hash, row.product_id)
    unique.push(enriched)
  }

  unique.sort((a, b) => b.score - a.score)

  const selected = []
  const bucketCounts = {}
  const usedCategories = new Map()

  // First pass: fill with per-bucket and per-category caps for diversity
  for (const row of unique) {
    if (selected.length >= TARGET) break
    const b = row.category_bucket
    bucketCounts[b] = bucketCounts[b] || 0
    if (bucketCounts[b] >= PER_BUCKET_CAP) continue
    const catCount = usedCategories.get(row.category_id) || 0
    if (catCount >= 8) continue
    selected.push(row)
    bucketCounts[b] += 1
    usedCategories.set(row.category_id, catCount + 1)
  }

  // Second pass: fill remaining slots by score
  if (selected.length < TARGET) {
    const selectedIds = new Set(selected.map((r) => r.product_id))
    for (const row of unique) {
      if (selected.length >= TARGET) break
      if (selectedIds.has(row.product_id)) continue
      selected.push(row)
      selectedIds.add(row.product_id)
    }
  }

  const selectedIds = new Set(selected.map((r) => r.product_id))
  for (const row of unique) {
    if (!selectedIds.has(row.product_id)) {
      excluded.push({ ...row, exclude_reason: 'not_selected_after_balance' })
    }
  }

  return { selected: selected.slice(0, TARGET), excluded }
}

async function validateCurated(pool, curated) {
  const ids = curated.products?.map((p) => p.product_id || p.id).filter(Boolean) || []
  if (ids.length !== TARGET) {
    throw new Error(`Curated list must contain exactly ${TARGET} product IDs (got ${ids.length})`)
  }
  const { rows } = await pool.query(
    `
    SELECT p.id AS product_id, p.base_sku, p.name, p.category_id, c.name AS category_name,
           pi.storage_path, pi.id AS image_id, pi.metadata
    FROM products p
    LEFT JOIN categories c ON c.id = p.category_id
    LEFT JOIN LATERAL (
      SELECT id, storage_path, metadata
      FROM product_images
      WHERE product_id = p.id AND deleted_at IS NULL AND variant_id IS NULL
        AND nullif(storage_path, '') IS NOT NULL
      ORDER BY CASE WHEN is_cover THEN 0 ELSE 1 END, sort_order ASC NULLS LAST
      LIMIT 1
    ) pi ON true
    WHERE p.organization_id = $1
      AND p.id = ANY($2::uuid[])
      AND p.deleted_at IS NULL
      AND p.is_active = true
    `,
    [organizationId, ids],
  )
  const byId = new Map(rows.map((r) => [r.product_id, r]))
  const missing = ids.filter((id) => !byId.has(id))
  const noImage = ids.filter((id) => byId.has(id) && !byId.get(id).storage_path)
  if (missing.length || noImage.length) {
    throw new Error(
      `Curated validation failed. missing=${missing.length} noImage=${noImage.length}`,
    )
  }
  return ids.map((id) => {
    const r = byId.get(id)
    return {
      ...r,
      source_hash: sourceHash(r.storage_path, r.metadata),
      category_bucket: categorizeLabel(r.category_name),
      score: 0,
      is_amar_sku: String(r.base_sku || '').startsWith('AMAR-'),
    }
  })
}

async function captureVisibilityBaseline(pool) {
  const { rows } = await pool.query(
    `SELECT id, is_public_visible
     FROM products
     WHERE organization_id = $1 AND deleted_at IS NULL`,
    [organizationId],
  )
  return {
    capturedAt: new Date().toISOString(),
    organizationId,
    products: rows.map((r) => ({ id: r.id, is_public_visible: r.is_public_visible })),
  }
}

async function main() {
  const pool = createPool()
  try {
    // Ensure column exists (migration may not be applied yet on remote)
    await pool.query(
      `ALTER TABLE products ADD COLUMN IF NOT EXISTS is_public_visible boolean NOT NULL DEFAULT true`,
    ).catch(() => {})

    const curated = readJson('selected-products.json')
    let selected
    let excluded = []
    let mode = 'deterministic'

    if (curated?.products?.length === TARGET || curated?.length === TARGET) {
      mode = 'curated'
      selected = await validateCurated(pool, curated.products ? curated : { products: curated })
    } else {
      const candidates = await loadCandidates(pool)
      const result = selectBalanced(candidates)
      selected = result.selected
      excluded = result.excluded
    }

    if (selected.length !== TARGET) {
      throw new Error(`Expected ${TARGET} selected products, got ${selected.length}`)
    }

    const payload = {
      selectedAt: new Date().toISOString(),
      organizationId,
      mode,
      count: selected.length,
      products: selected.map((r, i) => ({
        rank: i + 1,
        product_id: r.product_id,
        base_sku: r.base_sku,
        name: r.name,
        category_id: r.category_id,
        category_name: r.category_name,
        category_bucket: r.category_bucket,
        available_stock: r.available_stock ?? null,
        selling_price: r.selling_price ?? null,
        image_id: r.image_id,
        storage_path: r.storage_path,
        source_hash: r.source_hash,
        is_amar_sku: Boolean(r.is_amar_sku),
        score: r.score ?? null,
      })),
      bucketCounts: selected.reduce((acc, r) => {
        acc[r.category_bucket] = (acc[r.category_bucket] || 0) + 1
        return acc
      }, {}),
    }

    writeJson('selected-products.json', payload)
    writeCsv('selected-products.csv', payload.products, [
      'rank',
      'product_id',
      'base_sku',
      'name',
      'category_id',
      'category_name',
      'category_bucket',
      'available_stock',
      'selling_price',
      'storage_path',
      'source_hash',
      'is_amar_sku',
      'score',
    ])
    writeCsv(
      'excluded-products.csv',
      excluded.map((r) => ({
        product_id: r.product_id,
        base_sku: r.base_sku,
        name: r.name,
        category_name: r.category_name,
        category_bucket: r.category_bucket,
        storage_path: r.storage_path,
        source_hash: r.source_hash,
        exclude_reason: r.exclude_reason,
      })),
      [
        'product_id',
        'base_sku',
        'name',
        'category_name',
        'category_bucket',
        'storage_path',
        'source_hash',
        'exclude_reason',
      ],
    )

    const visibility = await captureVisibilityBaseline(pool)
    writeJson('visibility-baseline.json', visibility)

    const integrity = await captureIntegrityBaseline(pool, organizationId)
    writeJson('integrity-baseline.json', integrity)

    console.log(
      JSON.stringify(
        {
          ok: true,
          mode,
          selected: selected.length,
          excluded: excluded.length,
          bucketCounts: payload.bucketCounts,
          reports: 'reports/public-50/',
        },
        null,
        2,
      ),
    )
  } finally {
    await pool.end()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
