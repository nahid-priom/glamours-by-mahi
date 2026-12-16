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

const sb = createClient(
  env.VITE_SUPABASE_URL || env.SUPABASE_URL,
  env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY,
)

const ORG_SLUG = 'glamourous-by-mahi'
const { data: org, error: orgErr } = await sb
  .from('organizations')
  .select('id')
  .eq('slug', ORG_SLUG)
  .is('deleted_at', null)
  .maybeSingle()
if (orgErr) throw orgErr

const { data: ctx, error: ctxErr } = await sb.rpc('get_storefront_fulfillment_context', {
  p_org_id: org.id,
})
if (ctxErr) throw ctxErr

const locationIds = ctx?.saleable_location_ids ?? []
const started = Date.now()
const { data: balances, error: balErr } = await sb
  .from('inventory_balances')
  .select(
    'variant_id, quantity, qty_reserved, location_id, product_variants!inner(id, product_id, is_active, deleted_at)',
  )
  .eq('organization_id', org.id)
  .in('location_id', locationIds)
  .is('deleted_at', null)
  .limit(2000)
if (balErr) throw balErr

const productIds = new Set()
for (const row of balances ?? []) {
  const available = Number(row.quantity ?? 0) - Number(row.qty_reserved ?? 0)
  if (available <= 0) continue
  const pv = row.product_variants
  if (!pv || pv.deleted_at || pv.is_active === false) continue
  productIds.add(pv.product_id)
}

const ids = [...productIds]
const published = []
for (let i = 0; i < ids.length; i += 80) {
  const chunk = ids.slice(i, i + 80)
  const { data, error } = await sb
    .from('products')
    .select('id, name, base_sku, status, is_active, is_public_visible, published_at')
    .eq('organization_id', org.id)
    .in('id', chunk)
    .is('deleted_at', null)
    .eq('is_active', true)
    .eq('is_public_visible', true)
    .or('status.eq.active,status.is.null')
    .not('published_at', 'is', null)
  if (error) {
    console.log(JSON.stringify({ chunkErr: error.message, at: i }))
    continue
  }
  published.push(...(data ?? []))
}

console.log(
  JSON.stringify(
    {
      ms: Date.now() - started,
      balances: balances?.length ?? 0,
      hqProductIds: ids.length,
      published: published.length,
      names: published.map((p) => p.name),
      hasJadu: published.some((p) => /Jadu Nagri/i.test(p.name)),
      hasChuri: published.some((p) => /AD Cut Churi/i.test(p.name)),
    },
    null,
    2,
  ),
)
