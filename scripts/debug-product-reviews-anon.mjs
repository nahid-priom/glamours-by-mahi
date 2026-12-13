import fs from 'node:fs'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'

const env = fs.readFileSync(path.join(process.cwd(), '.env'), 'utf8')
function get(key) {
  const m = env.match(new RegExp(`^${key}=(.+)$`, 'm'))
  return m ? m[1].trim().replace(/^['"]|['"]$/g, '') : ''
}

const url = get('VITE_SUPABASE_URL')
const anon = get('VITE_SUPABASE_ANON_KEY')
if (!url || !anon) {
  console.error('missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY')
  process.exit(1)
}

const supabase = createClient(url, anon)
const productId = 'cec40a90-52d5-4360-9aad-0351d91c61c1'

const list = await supabase.rpc('list_product_reviews_public', {
  p_product_id: productId,
  p_limit: 10,
})
console.log('list error:', list.error?.message ?? null)
console.log('list data:', list.data)

const submit = await supabase.rpc('submit_product_review', {
  p_product_id: productId,
  p_rating: 5,
  p_reviewer_name: 'Anon Test',
  p_body: 'from anon client',
  p_title: 'Anon',
  p_reviewer_phone: null,
})
console.log('submit error:', submit.error?.message ?? null)
console.log('submit data:', submit.data)
