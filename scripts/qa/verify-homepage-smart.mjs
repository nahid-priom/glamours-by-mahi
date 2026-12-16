import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'
import pg from 'pg'
import path from 'node:path'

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

const sb = createClient(
  env.VITE_SUPABASE_URL || env.SUPABASE_URL,
  env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY,
)

async function rpcSort(sort, pageSize = 10) {
  const t0 = Date.now()
  const { data, error } = await sb.rpc('get_storefront_catalog_page', {
    p_org_slug: 'glamourous-by-mahi',
    p_sort: sort,
    p_page: 1,
    p_page_size: pageSize,
  })
  return {
    sort,
    ms: Date.now() - t0,
    error: error?.message || null,
    total: data?.total_count ?? null,
    meta: {
      sort: data?.sort,
      sold_within_days: data?.sold_within_days,
      published_within_days: data?.published_within_days,
      net_returns: data?.net_returns,
    },
    names: (data?.items || []).map((i) => ({
      name: i.name,
      stock: i.availableStock,
      publishedAt: i.publishedAt,
      unitsSold: i.unitsSold,
    })),
  }
}

const results = {}
for (const sort of ['new_arrivals', 'homepage_bestselling', 'trending', 'newest']) {
  results[sort] = await rpcSort(sort, 8)
}

// DB cross-check top net 30d vs RPC
const match = envText.match(/^DATABASE_URL=(.+)$/m)
const url = match[1].trim().replace(/^['"]|['']$/g, '')
const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } })
await client.connect()
let netTop = []
try {
  const q = await client.query(`
    WITH sold AS (
      SELECT pv.product_id, sum(si.qty)::numeric AS qty
      FROM public.sale_items si
      JOIN public.sales s ON s.id = si.sale_id
      JOIN public.product_variants pv ON pv.id = si.variant_id
      WHERE s.status = 'completed' AND s.deleted_at IS NULL AND si.deleted_at IS NULL
        AND s.completed_at >= (timezone('utc', now()) - interval '30 days')
      GROUP BY pv.product_id
    ),
    returned AS (
      SELECT pv.product_id, sum(sri.qty)::numeric AS qty
      FROM public.sale_return_items sri
      JOIN public.sale_returns sr ON sr.id = sri.sale_return_id
      JOIN public.product_variants pv ON pv.id = sri.variant_id
      WHERE sri.deleted_at IS NULL AND sr.deleted_at IS NULL
        AND sr.status IN ('approved', 'completed')
        AND sr.created_at >= (timezone('utc', now()) - interval '30 days')
      GROUP BY pv.product_id
    )
    SELECT p.name, greatest(coalesce(s.qty,0) - coalesce(r.qty,0), 0) AS net_qty
    FROM sold s
    LEFT JOIN returned r ON r.product_id = s.product_id
    JOIN public.products p ON p.id = s.product_id
    WHERE greatest(coalesce(s.qty,0) - coalesce(r.qty,0), 0) > 0
    ORDER BY net_qty DESC
    LIMIT 8
  `)
  netTop = q.rows
} finally {
  await client.end()
}

console.log(JSON.stringify({ results, netTop }, null, 2))
