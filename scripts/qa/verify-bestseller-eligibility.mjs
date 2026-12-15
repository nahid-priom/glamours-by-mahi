import fs from 'node:fs'
import path from 'node:path'
import pg from 'pg'

const env = fs.readFileSync(path.join(process.cwd(), '.env'), 'utf8')
const match = env.match(/^DATABASE_URL=(.+)$/m)
const url = match[1].trim().replace(/^['"]|['']$/g, '')
const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } })
await client.connect()
try {
  const org = await client.query(`
    SELECT id FROM public.organizations
    WHERE slug = 'glamourous-by-mahi' AND deleted_at IS NULL LIMIT 1
  `)
  const orgId = org.rows[0].id
  const branch = await client.query(`
    SELECT id, name, is_central FROM public.branches
    WHERE organization_id = $1 AND is_active AND deleted_at IS NULL
    ORDER BY is_central DESC, created_at ASC LIMIT 1
  `, [orgId])
  console.log('hq branch', branch.rows[0])

  const q = await client.query(`
    WITH sold AS (
      SELECT pv.product_id, sum(si.qty)::numeric AS qty
      FROM public.sale_items si
      JOIN public.sales s ON s.id = si.sale_id
      JOIN public.product_variants pv ON pv.id = si.variant_id
      WHERE s.organization_id = $1
        AND s.status = 'completed' AND s.deleted_at IS NULL AND si.deleted_at IS NULL
        AND s.completed_at >= (timezone('utc', now()) - interval '30 days')
      GROUP BY pv.product_id
    ),
    returned AS (
      SELECT pv.product_id, sum(sri.qty)::numeric AS qty
      FROM public.sale_return_items sri
      JOIN public.sale_returns sr ON sr.id = sri.sale_return_id
      JOIN public.product_variants pv ON pv.id = sri.variant_id
      WHERE sri.organization_id = $1 AND sri.deleted_at IS NULL AND sr.deleted_at IS NULL
        AND sr.status IN ('approved', 'completed')
        AND sr.created_at >= (timezone('utc', now()) - interval '30 days')
      GROUP BY pv.product_id
    ),
    net AS (
      SELECT s.product_id, greatest(coalesce(s.qty,0) - coalesce(r.qty,0), 0) AS net_qty
      FROM sold s
      LEFT JOIN returned r ON r.product_id = s.product_id
      WHERE greatest(coalesce(s.qty,0) - coalesce(r.qty,0), 0) > 0
    ),
    saleable AS (
      SELECT sl.id FROM public.stock_locations sl
      WHERE sl.organization_id = $1 AND sl.branch_id = $2
        AND sl.location_type = 'saleable' AND sl.is_active AND sl.deleted_at IS NULL
    ),
    hq_stock AS (
      SELECT pv.product_id,
             sum(greatest(coalesce(ib.quantity,0)-coalesce(ib.qty_reserved,0),0)) AS avail
      FROM public.inventory_balances ib
      JOIN saleable s ON s.id = ib.location_id
      JOIN public.product_variants pv ON pv.id = ib.variant_id
      WHERE ib.organization_id = $1 AND ib.deleted_at IS NULL
      GROUP BY pv.product_id
      HAVING sum(greatest(coalesce(ib.quantity,0)-coalesce(ib.qty_reserved,0),0)) > 0
    )
    SELECT p.name, n.net_qty, p.is_active, p.is_public_visible, p.published_at IS NOT NULL AS published,
           p.status, coalesce(h.avail,0) AS hq_avail
    FROM net n
    JOIN public.products p ON p.id = n.product_id
    LEFT JOIN hq_stock h ON h.product_id = n.product_id
    ORDER BY n.net_qty DESC
    LIMIT 15
  `, [orgId, branch.rows[0].id])
  console.log(q.rows)

  const eligible = q.rows.filter(
    (r) =>
      r.is_active &&
      r.is_public_visible &&
      r.published &&
      (r.status == null || r.status === 'active') &&
      Number(r.hq_avail) > 0,
  )
  console.log('eligible among top15', eligible.length, eligible.map((r) => r.name))

  // Any eligible product with net sales 30d?
  const any = await client.query(`
    WITH sold AS (
      SELECT pv.product_id, sum(si.qty)::numeric AS qty
      FROM public.sale_items si
      JOIN public.sales s ON s.id = si.sale_id
      JOIN public.product_variants pv ON pv.id = si.variant_id
      WHERE s.organization_id = $1 AND s.status='completed' AND s.deleted_at IS NULL AND si.deleted_at IS NULL
        AND s.completed_at >= (timezone('utc', now()) - interval '30 days')
      GROUP BY pv.product_id
    ),
    returned AS (
      SELECT pv.product_id, sum(sri.qty)::numeric AS qty
      FROM public.sale_return_items sri
      JOIN public.sale_returns sr ON sr.id = sri.sale_return_id
      JOIN public.product_variants pv ON pv.id = sri.variant_id
      WHERE sri.organization_id = $1 AND sri.deleted_at IS NULL AND sr.deleted_at IS NULL
        AND sr.status IN ('approved','completed')
        AND sr.created_at >= (timezone('utc', now()) - interval '30 days')
      GROUP BY pv.product_id
    ),
    saleable AS (
      SELECT sl.id FROM public.stock_locations sl
      WHERE sl.organization_id = $1 AND sl.branch_id = $2
        AND sl.location_type = 'saleable' AND sl.is_active AND sl.deleted_at IS NULL
    ),
    hq AS (
      SELECT pv.product_id
      FROM public.inventory_balances ib
      JOIN saleable s ON s.id = ib.location_id
      JOIN public.product_variants pv ON pv.id = ib.variant_id AND pv.deleted_at IS NULL AND pv.is_active
      WHERE ib.organization_id = $1 AND ib.deleted_at IS NULL
      GROUP BY pv.product_id
      HAVING sum(greatest(coalesce(ib.quantity,0)-coalesce(ib.qty_reserved,0),0)) > 0
    )
    SELECT count(*)::int AS n
    FROM sold so
    LEFT JOIN returned re ON re.product_id = so.product_id
    JOIN hq ON hq.product_id = so.product_id
    JOIN public.products p ON p.id = so.product_id
    WHERE greatest(coalesce(so.qty,0)-coalesce(re.qty,0),0) > 0
      AND p.deleted_at IS NULL AND p.is_active AND p.is_public_visible
      AND p.published_at IS NOT NULL AND coalesce(p.status,'active')='active'
  `, [orgId, branch.rows[0].id])
  console.log('eligible with net sales 30d', any.rows[0])

  const any7 = await client.query(`
    SELECT count(*)::int AS n
    FROM public.sales s
    WHERE s.organization_id = $1 AND s.status='completed' AND s.deleted_at IS NULL
      AND s.completed_at >= (timezone('utc', now()) - interval '7 days')
  `, [orgId])
  console.log('completed sales 7d', any7.rows[0])
} finally {
  await client.end()
}
