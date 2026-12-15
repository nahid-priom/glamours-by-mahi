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

const key =
  env.SUPABASE_SERVICE_ROLE_KEY ||
  env.VITE_SUPABASE_ANON_KEY ||
  env.SUPABASE_ANON_KEY
console.log('using key kind', env.SUPABASE_SERVICE_ROLE_KEY ? 'service_role' : 'anon')

const sb = createClient(env.VITE_SUPABASE_URL || env.SUPABASE_URL, key)

const { count: salesCount, error: e1 } = await sb
  .from('sales')
  .select('id', { count: 'exact', head: true })
console.log('sales count', salesCount, e1?.message || 'ok')

const { count: completed } = await sb
  .from('sales')
  .select('id', { count: 'exact', head: true })
  .eq('status', 'completed')
console.log('completed sales', completed)

const { data: sample } = await sb
  .from('sales')
  .select('id, status, channel, order_source, completed_at, created_at')
  .order('created_at', { ascending: false })
  .limit(5)
console.log('sample', sample)

const { count: items } = await sb
  .from('sale_items')
  .select('id', { count: 'exact', head: true })
console.log('sale_items', items)

const { count: returns } = await sb
  .from('sale_returns')
  .select('id', { count: 'exact', head: true })
console.log('sale_returns', returns)

// published_at distribution
const { data: pubs } = await sb
  .from('products')
  .select('published_at')
  .not('published_at', 'is', null)
  .order('published_at', { ascending: true })
  .limit(5)
const { data: pubsLate } = await sb
  .from('products')
  .select('published_at')
  .not('published_at', 'is', null)
  .order('published_at', { ascending: false })
  .limit(5)
console.log('oldest published_at', pubs)
console.log('newest published_at', pubsLate)

const { data: newestRpc, error: e2 } = await sb.rpc('get_storefront_catalog_page', {
  p_sort: 'newest',
  p_page_size: 5,
})
console.log('newest rpc', e2?.message || 'ok', 'total', newestRpc?.total_count)
console.log(
  'newest names',
  (newestRpc?.items || []).map((i) => i.name),
)
