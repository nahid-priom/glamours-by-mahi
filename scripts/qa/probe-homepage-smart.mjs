import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'fs'

const env = Object.fromEntries(
  readFileSync('.env', 'utf8')
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => {
      const i = l.indexOf('=')
      return [l.slice(0, i), l.slice(i + 1).replace(/^["']|["']$/g, '')]
    }),
)

const sb = createClient(
  env.VITE_SUPABASE_URL || env.SUPABASE_URL,
  env.VITE_SUPABASE_ANON_KEY ||
    env.SUPABASE_ANON_KEY ||
    env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    env.SUPABASE_SERVICE_ROLE_KEY,
)

const { data: pubs, error: e1 } = await sb
  .from('products')
  .select(
    'id, name, published_at, created_at, updated_at, is_active, is_public_visible, status',
  )
  .not('published_at', 'is', null)
  .eq('is_active', true)
  .order('published_at', { ascending: false })
  .limit(8)
console.log('recent published', e1?.message || 'ok')
console.log(JSON.stringify(pubs, null, 2))

const { count: nullPub } = await sb
  .from('products')
  .select('id', { count: 'exact', head: true })
  .is('published_at', null)
  .eq('is_active', true)
const { count: hasPub } = await sb
  .from('products')
  .select('id', { count: 'exact', head: true })
  .not('published_at', 'is', null)
console.log('active null published_at', nullPub, 'with published_at', hasPub)

// Same published_at vs created_at?
const same = (pubs || []).filter(
  (p) => p.published_at && p.created_at && p.published_at.slice(0, 16) === p.created_at.slice(0, 16),
)
console.log(
  'recent pubs where published≈created (minute)',
  same.length,
  '/',
  (pubs || []).length,
)

const { data: salesCols, error: eRpc } = await sb.rpc('get_storefront_catalog_page', {
  p_sort: 'bestselling',
  p_page_size: 3,
})
console.log('rpc err', eRpc?.message || 'ok')
console.log(
  'bestselling',
  JSON.stringify(salesCols?.items?.slice?.(0, 3) || salesCols)?.slice(0, 1200),
)

const { data: ret, error: e2 } = await sb
  .from('sale_return_items')
  .select('id, qty, variant_id')
  .limit(1)
console.log('sale_return_items', e2?.message || 'ok', ret)

const { data: saleSample, error: e3 } = await sb
  .from('sales')
  .select('id, status, channel, order_source, completed_at, created_at, branch_id')
  .eq('status', 'completed')
  .order('created_at', { ascending: false })
  .limit(8)
console.log('sales sample', e3?.message || 'ok', saleSample)

const { data: chans } = await sb
  .from('sales')
  .select('channel, order_source')
  .eq('status', 'completed')
  .limit(200)
const freq = {}
for (const r of chans || []) {
  const k = `${r.channel || '?'}|${r.order_source || '?'}`
  freq[k] = (freq[k] || 0) + 1
}
console.log('channel freq (sample 200)', freq)

// Sales in last 30 days
const since30 = new Date(Date.now() - 30 * 864e5).toISOString()
const { count: sales30 } = await sb
  .from('sales')
  .select('id', { count: 'exact', head: true })
  .eq('status', 'completed')
  .gte('completed_at', since30)
console.log('completed sales last 30d (completed_at)', sales30)

const since7 = new Date(Date.now() - 7 * 864e5).toISOString()
const { count: sales7 } = await sb
  .from('sales')
  .select('id', { count: 'exact', head: true })
  .eq('status', 'completed')
  .gte('completed_at', since7)
console.log('completed sales last 7d', sales7)

// published within 30 days
const { count: new30 } = await sb
  .from('products')
  .select('id', { count: 'exact', head: true })
  .not('published_at', 'is', null)
  .gte('published_at', since30)
  .eq('is_active', true)
console.log('products published_at within 30d', new30)
