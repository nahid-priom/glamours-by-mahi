import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'

const env = Object.fromEntries(
  readFileSync('.env', 'utf8')
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => {
      const i = l.indexOf('=')
      return [l.slice(0, i), l.slice(i + 1).replace(/^["']|["']$/g, '')]
    }),
)

const url = env.VITE_SUPABASE_URL || env.SUPABASE_URL
const key = env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY
const sb = createClient(url, key)

const runs = []
for (let i = 0; i < 3; i++) {
  const { data, error } = await sb.rpc('get_storefront_catalog_page', {
    p_org_slug: 'glamourous-by-mahi',
    p_search: null,
    p_category_id: null,
    p_brand_id: null,
    p_min_price: null,
    p_max_price: null,
    p_sort: 'newest',
    p_page: 1,
    p_page_size: 24,
  })
  runs.push({
    error: error?.message ?? null,
    total: data?.total_count ?? null,
    n: data?.items?.length ?? 0,
    names: (data?.items ?? []).map((item) => item.name),
    branch: data?.fulfillment_branch_id ?? null,
  })
}

console.log(JSON.stringify(runs, null, 2))
