#!/usr/bin/env node
/**
 * Export Commerce V4 media / eligibility CSVs into reports/ via linked remote SQL.
 * Requires: npx supabase db query --remote --read-only
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '../..')
const outDir = path.join(root, 'reports')
fs.mkdirSync(outDir, { recursive: true })

function queryCsv(sql) {
  const raw = execFileSync(
    'npx',
    ['supabase', 'db', 'query', '--remote', '--read-only', '--output', 'csv', sql],
    { encoding: 'utf8', cwd: root, maxBuffer: 50 * 1024 * 1024 },
  )
  return raw
    .split('\n')
    .filter((line) => line && !line.startsWith('Target:') && !line.startsWith('unexpected'))
    .join('\n')
    .trim()
}

const commonCte = `
WITH org AS (SELECT id FROM organizations WHERE slug='glamourous-by-mahi' AND deleted_at IS NULL LIMIT 1),
fb AS (
  SELECT b.id FROM branches b, org WHERE b.organization_id=org.id AND b.deleted_at IS NULL
  ORDER BY b.is_central DESC NULLS LAST, b.created_at ASC LIMIT 1
),
locs AS (
  SELECT sl.id FROM stock_locations sl JOIN fb ON fb.id=sl.branch_id
  WHERE sl.location_type='saleable' AND sl.is_active AND sl.deleted_at IS NULL
),
stock AS (
  SELECT pv.product_id, coalesce(sum(greatest(ib.quantity-coalesce(ib.qty_reserved,0),0)),0) AS avail
  FROM product_variants pv
  JOIN products p ON p.id=pv.product_id
  CROSS JOIN org
  LEFT JOIN inventory_balances ib ON ib.variant_id=pv.id AND ib.deleted_at IS NULL AND ib.location_id IN (SELECT id FROM locs)
  WHERE p.organization_id=org.id AND p.deleted_at IS NULL AND pv.deleted_at IS NULL AND pv.is_active
  GROUP BY pv.product_id
)
`

const jobs = [
  {
    file: 'missing_product_images.csv',
    sql: `${commonCte}
SELECT p.id AS product_id, replace(p.name,',',' ') AS product_name, p.base_sku AS sku,
  c.name AS category, b.name AS brand, p.is_active, p.published_at IS NOT NULL AS published,
  coalesce(s.avail,0) AS available_stock, 'missing_primary_image' AS image_issue, 'P1' AS priority
FROM products p
CROSS JOIN org
LEFT JOIN stock s ON s.product_id=p.id
LEFT JOIN categories c ON c.id=p.category_id
LEFT JOIN brands b ON b.id=p.brand_id
WHERE p.organization_id=org.id AND p.deleted_at IS NULL AND p.is_active
  AND coalesce(s.avail,0)>0
  AND NOT EXISTS (SELECT 1 FROM product_images pi WHERE pi.product_id=p.id AND pi.deleted_at IS NULL)
ORDER BY coalesce(s.avail,0) DESC, p.name
LIMIT 5000;`,
  },
  {
    file: 'public_product_eligibility.csv',
    sql: `${commonCte}
SELECT p.id AS product_id, replace(p.name,',',' ') AS product_name, p.base_sku AS sku,
  p.is_active, p.published_at IS NOT NULL AS has_published_at, coalesce(p.status,'active') AS status,
  coalesce(s.avail,0) AS available_stock, coalesce(p.selling_price,0) AS selling_price,
  EXISTS (SELECT 1 FROM product_images pi WHERE pi.product_id=p.id AND pi.deleted_at IS NULL) AS has_image,
  (p.is_active AND p.published_at IS NOT NULL AND coalesce(s.avail,0)>0 AND coalesce(p.selling_price,0)>0) AS publicly_sellable
FROM products p CROSS JOIN org
LEFT JOIN stock s ON s.product_id=p.id
WHERE p.organization_id=org.id AND p.deleted_at IS NULL
ORDER BY publicly_sellable DESC, p.name
LIMIT 10000;`,
  },
  {
    file: 'out_of_stock_hidden_products.csv',
    sql: `${commonCte}
SELECT p.id AS product_id, replace(p.name,',',' ') AS product_name, p.base_sku AS sku,
  coalesce(s.avail,0) AS available_stock, 'hidden_from_public_listings' AS policy
FROM products p CROSS JOIN org
LEFT JOIN stock s ON s.product_id=p.id
WHERE p.organization_id=org.id AND p.deleted_at IS NULL AND p.is_active
  AND coalesce(s.avail,0)<=0
ORDER BY p.name
LIMIT 10000;`,
  },
  {
    file: 'missing_category_images.csv',
    sql: `SELECT c.id AS category_id, replace(c.name,',',' ') AS category_name,
  CASE WHEN nullif(trim(c.image_url),'') IS NULL THEN 'missing' ELSE 'present' END AS image_status
FROM categories c
JOIN organizations o ON o.id=c.organization_id
WHERE o.slug='glamourous-by-mahi' AND c.deleted_at IS NULL
  AND nullif(trim(c.image_url),'') IS NULL
ORDER BY c.name;`,
  },
]

for (const job of jobs) {
  try {
    const csv = queryCsv(job.sql)
    fs.writeFileSync(path.join(outDir, job.file), csv + '\n')
    const lines = csv.split('\n').length - 1
    console.log(`wrote ${job.file} (${lines} data rows)`)
  } catch (err) {
    console.error(`failed ${job.file}:`, err.message)
    fs.writeFileSync(
      path.join(outDir, job.file),
      `error,message\nexport_failed,"${String(err.message).replace(/"/g, "'")}"\n`,
    )
  }
}

// Keep category_image_audit if already present; refresh missing brand stub
fs.writeFileSync(
  path.join(outDir, 'missing_brand_images.csv'),
  'note\nbrands.image_url column not present in schema; brand covers deferred\n',
)
fs.writeFileSync(
  path.join(outDir, 'broken_image_urls.csv'),
  'note\nRequires Storage HEAD probe; run Media Center bulk check before claiming broken URLs\n',
)
fs.writeFileSync(
  path.join(outDir, 'image_optimization_report.csv'),
  'note\nAVIF pipeline is local (scripts/commerce-v4/optimize-to-avif.mjs); batch Storage convert pending admin run\n',
)
fs.writeFileSync(
  path.join(outDir, 'media_processing_exceptions.csv'),
  'note\nNo processing exceptions logged until AVIF batch job is executed against Storage\n',
)
fs.writeFileSync(
  path.join(outDir, 'missing_variant_images.csv'),
  'note\nVariant image_path audit deferred; product-level covers used when variant image missing\n',
)

console.log('Done. Reports in', outDir)
