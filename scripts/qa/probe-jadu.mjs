import { createClient } from '@supabase/supabase-js'
import { existsSync, readFileSync } from 'node:fs'

function loadEnv(path) {
  if (!existsSync(path)) return {}
  return Object.fromEntries(
    readFileSync(path, 'utf8')
      .split(/\r?\n/)
      .filter((l) => l && !l.startsWith('#'))
      .map((l) => {
        const i = l.indexOf('=')
        return [l.slice(0, i), l.slice(i + 1).replace(/^["']|["']$/g, '')]
      }),
  )
}

const env = { ...loadEnv('.env'), ...loadEnv('.env.local') }

const anon = createClient(
  env.VITE_SUPABASE_URL || env.SUPABASE_URL,
  env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY,
)
const admin = createClient(
  env.VITE_SUPABASE_URL || env.SUPABASE_URL,
  env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } },
)

const { data: org, error: orgErr } = await admin
  .from('organizations')
  .select('id, slug')
  .eq('slug', 'glamourous-by-mahi')
  .is('deleted_at', null)
  .maybeSingle()
console.log('org', { org, orgErr, hasServiceKey: Boolean(env.SUPABASE_SERVICE_ROLE_KEY), url: env.VITE_SUPABASE_URL || env.SUPABASE_URL })

const { data: products, error: prodErr } = await admin
  .from('products')
  .select(
    'id, name, base_sku, status, is_active, is_public_visible, published_at, deleted_at, selling_price, organization_id',
  )
  .ilike('name', '%Jadu Nagri%')
console.log('prodErr', prodErr)

console.log('=== products ===')
console.log(JSON.stringify(products, null, 2))

const ids = (products ?? []).map((p) => p.id)
if (!ids.length) process.exit(0)

const { data: variants } = await admin
  .from('product_variants')
  .select('id, product_id, sku, is_active, deleted_at, selling_price')
  .in('product_id', ids)

console.log('=== variants ===')
console.log(JSON.stringify(variants, null, 2))

const variantIds = (variants ?? []).map((v) => v.id)
const { data: balances } = await admin
  .from('inventory_balances')
  .select('variant_id, location_id, quantity, qty_reserved, deleted_at, organization_id')
  .in('variant_id', variantIds)

console.log('=== balances ===')
console.log(JSON.stringify(balances, null, 2))

const locIds = [...new Set((balances ?? []).map((b) => b.location_id).filter(Boolean))]
const { data: locations } = await admin
  .from('stock_locations')
  .select('id, name, location_type, branch_id, is_active, deleted_at')
  .in('id', locIds.length ? locIds : ['00000000-0000-0000-0000-000000000000'])

console.log('=== locations ===')
console.log(JSON.stringify(locations, null, 2))

const { data: ctx } = await anon.rpc('get_storefront_fulfillment_context', {
  p_org_id: org.id,
})
console.log('=== fulfillment ===')
console.log(
  JSON.stringify(
    { branch_id: ctx?.branch_id, saleable_location_ids: ctx?.saleable_location_ids },
    null,
    2,
  ),
)

const { data: rpc, error: rpcErr } = await anon.rpc('get_storefront_catalog_page', {
  p_org_slug: 'glamourous-by-mahi',
  p_search: 'Jadu',
  p_category_id: null,
  p_brand_id: null,
  p_min_price: null,
  p_max_price: null,
  p_sort: 'newest',
  p_page: 1,
  p_page_size: 24,
})
console.log('=== rpc search Jadu ===')
console.log(
  JSON.stringify(
    {
      error: rpcErr ? { message: rpcErr.message, code: rpcErr.code } : null,
      total: rpc?.total_count,
      names: (rpc?.items ?? []).map((i) => i.name),
    },
    null,
    2,
  ),
)
