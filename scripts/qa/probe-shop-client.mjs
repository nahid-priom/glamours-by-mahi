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

for (let run = 1; run <= 3; run++) {
  const { data, error } = await sb.rpc('get_storefront_catalog_page', {
    p_org_slug: 'glamourous-by-mahi',
    p_sort: 'newest',
    p_page: 1,
    p_page_size: 24,
  })
  if (error) {
    console.log({ run, error: error.message })
    continue
  }
  const items = data?.items ?? []
  const media = []
  for (const item of items) {
    const path = item.thumbnailPath || item.thumbnail_path
    let signed = null
    let signErr = null
    if (path) {
      const res = await sb.storage.from('product-images').createSignedUrl(path, 3600, {
        transform: { width: 480, resize: 'cover', quality: 75 },
      })
      signed = res.data?.signedUrl ? 'ok' : null
      signErr = res.error?.message ?? null
    }
    media.push({
      name: item.name,
      productId: item.productId,
      stock: item.availableStock,
      price: item.price,
      path: path || null,
      signed,
      signErr,
    })
  }
  console.log(JSON.stringify({ run, total: data.total_count, media }, null, 2))
}
