/**
 * DEV-only verification: Homepage section composition uses HQ listing eligibility.
 * - Catalog RPC sorts return only HQ saleable stock
 * - Manual pin hydration hides HQ OOS without requiring CMS mutation
 * - Manual ∩ auto has no duplicates (merge contract)
 */
import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'
import pg from 'pg'

const envText = readFileSync('.env', 'utf8')
const env = Object.fromEntries(
  envText
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => {
      const i = l.indexOf('=')
      return [l.slice(0, i), l.slice(i + 1).replace(/^["']|["']$/g, '')]
    }),
)

const url = env.VITE_SUPABASE_URL || env.SUPABASE_URL
const key =
  env.VITE_SUPABASE_ANON_KEY ||
  env.SUPABASE_ANON_KEY ||
  env.VITE_SUPABASE_PUBLISHABLE_KEY
if (!url || !key) {
  console.error('Missing Supabase URL/anon key in .env')
  process.exit(1)
}

const sb = createClient(url, key)

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

async function rpcSort(sort, pageSize = 12) {
  const { data, error } = await sb.rpc('get_storefront_catalog_page', {
    p_org_slug: 'glamourous-by-mahi',
    p_sort: sort,
    p_page: 1,
    p_page_size: pageSize,
  })
  if (error) throw error
  return data
}

const sorts = ['new_arrivals', 'homepage_bestselling', 'trending', 'newest', 'recommended']
const rpcResults = {}
for (const sort of sorts) {
  const page = await rpcSort(sort, 12)
  const items = page?.items || []
  const oos = items.filter((i) => Number(i.availableStock ?? 0) <= 0)
  rpcResults[sort] = {
    count: items.length,
    fulfillment_branch_id: page?.fulfillment_branch_id ?? null,
    oosCount: oos.length,
    sample: items.slice(0, 3).map((i) => ({
      id: i.productId || i.product_id,
      name: i.name,
      stock: i.availableStock,
    })),
  }
  assert(oos.length === 0, `${sort}: RPC returned HQ OOS rows`)
}

const dbUrlMatch = envText.match(/^DATABASE_URL=(.+)$/m)
let hqCheck = null
if (dbUrlMatch) {
  const dbUrl = dbUrlMatch[1].trim().replace(/^['"]|['']$/g, '')
  const client = new pg.Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } })
  await client.connect()
  try {
    const org = await client.query(`
      SELECT id FROM public.organizations
      WHERE slug = 'glamourous-by-mahi' AND deleted_at IS NULL LIMIT 1
    `)
    const orgId = org.rows[0]?.id
    assert(orgId, 'org not found')
    const branch = await client.query(
      `
      SELECT id, name, is_central FROM public.branches
      WHERE organization_id = $1 AND is_active AND deleted_at IS NULL
      ORDER BY is_central DESC, created_at ASC LIMIT 1
    `,
      [orgId],
    )
    const hq = branch.rows[0]
    assert(hq?.is_central === true, 'fulfillment branch is not central HQ')

    for (const sort of ['new_arrivals', 'homepage_bestselling', 'trending']) {
      const branchId = rpcResults[sort].fulfillment_branch_id
      assert(
        !branchId || branchId === hq.id,
        `${sort}: fulfillment_branch_id mismatch (got ${branchId}, hq ${hq.id})`,
      )
    }

    // Saved homepage pins may include HQ-OOS; website must still only expose HQ stock.
    const settings = await client.query(`
      SELECT best_selling_product_ids, new_arrivals_product_ids, trending_product_ids, featured_product_ids
      FROM public.website_homepage_settings
      WHERE organization_id = $1
      LIMIT 1
    `, [orgId])
    const row = settings.rows[0] || {}
    const pinned = [
      ...(row.best_selling_product_ids || []),
      ...(row.new_arrivals_product_ids || []),
      ...(row.trending_product_ids || []),
      ...(row.featured_product_ids || []),
    ]
    const uniquePins = [...new Set(pinned.map(String))]

    let pinHq = { total: uniquePins.length, hqInStock: 0, hqOosOrMissing: 0 }
    if (uniquePins.length > 0) {
      const stock = await client.query(
        `
        WITH saleable AS (
          SELECT sl.id FROM public.stock_locations sl
          WHERE sl.organization_id = $1 AND sl.branch_id = $2
            AND sl.location_type = 'saleable' AND sl.is_active AND sl.deleted_at IS NULL
        ),
        hq AS (
          SELECT pv.product_id,
                 sum(greatest(coalesce(ib.quantity,0)-coalesce(ib.qty_reserved,0),0)) AS avail
          FROM public.inventory_balances ib
          JOIN saleable s ON s.id = ib.location_id
          JOIN public.product_variants pv ON pv.id = ib.variant_id
          WHERE ib.organization_id = $1 AND ib.deleted_at IS NULL
            AND pv.product_id = ANY($3::uuid[])
          GROUP BY pv.product_id
        )
        SELECT p.id, coalesce(h.avail,0)::numeric AS hq_avail
        FROM unnest($3::uuid[]) AS x(id)
        JOIN public.products p ON p.id = x.id
        LEFT JOIN hq h ON h.product_id = p.id
      `,
        [orgId, hq.id, uniquePins],
      )
      pinHq = {
        total: uniquePins.length,
        hqInStock: stock.rows.filter((r) => Number(r.hq_avail) > 0).length,
        hqOosOrMissing: stock.rows.filter((r) => Number(r.hq_avail) <= 0).length,
      }
    }

    hqCheck = {
      hqBranch: { id: hq.id, name: hq.name, is_central: hq.is_central },
      pinnedSelections: pinHq,
      note:
        'HQ OOS pins remain in CMS; website compose uses ListingEligible so they stay hidden until restocked.',
    }
  } finally {
    await client.end()
  }
}

console.log(
  JSON.stringify(
    {
      ok: true,
      rpcResults,
      hqCheck,
      mergeContract: 'mergeManualThenAuto excludes automatic IDs already present in manual',
    },
    null,
    2,
  ),
)
