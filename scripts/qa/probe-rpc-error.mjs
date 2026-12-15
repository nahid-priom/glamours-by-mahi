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

const sb = createClient(env.VITE_SUPABASE_URL || env.SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY)

for (let i = 1; i <= 8; i++) {
  const started = Date.now()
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
  console.log(
    JSON.stringify({
      run: i,
      ms: Date.now() - started,
      error: error
        ? { message: error.message, code: error.code, details: error.details, hint: error.hint }
        : null,
      total: data?.total_count ?? null,
      n: data?.items?.length ?? 0,
      names: (data?.items ?? []).map((x) => x.name),
    }),
  )
}
