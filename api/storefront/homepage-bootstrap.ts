/**
 * Same-origin public Homepage bootstrap for CDN caching (Vercel Edge).
 *
 * Returns a thin signal payload. Product card payloads stay on the client so
 * existing HQ eligibility, manual/auto merge, pricing, and signed-image rules
 * remain the single source of truth (no duplicated business logic here).
 *
 * Cache-Control is public + short TTL. Never includes auth, cart, or PII.
 */

export const config = {
  runtime: 'edge',
}

const ORG_SLUG = 'glamourous-by-mahi'
const CACHE_TTL_SEC = 45
const SWR_SEC = 30

function json(body: unknown, status = 200, cache = true): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    Vary: 'Accept-Encoding',
  })
  if (cache && status === 200) {
    headers.set(
      'Cache-Control',
      `public, s-maxage=${CACHE_TTL_SEC}, stale-while-revalidate=${SWR_SEC}`,
    )
  } else {
    headers.set('Cache-Control', 'no-store')
  }
  return new Response(JSON.stringify(body), { status, headers })
}

export default async function handler(request: Request): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return json({ ok: false, error: 'method_not_allowed' }, 405, false)
  }

  const supabaseUrl =
    process.env.VITE_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey =
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !anonKey) {
    // Local vite preview has no edge env — tell client to use authoritative path.
    return json(
      {
        ok: true,
        useClient: true,
        reason: 'missing_supabase_env',
        orgSlug: ORG_SLUG,
        asOf: new Date().toISOString(),
      },
      200,
      false,
    )
  }

  // Parallel warm of public RPCs so origin work is coalesced for CDN fills.
  // Client still performs merge/hydration with existing storefront services.
  const rpcUrl = `${supabaseUrl.replace(/\/$/, '')}/rest/v1/rpc/get_storefront_catalog_page`
  const headers = {
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
    'Content-Type': 'application/json',
    Prefer: 'return=representation',
  }

  const bodyFor = (sort: string, pageSize: number) =>
    JSON.stringify({
      p_org_slug: ORG_SLUG,
      p_search: null,
      p_category_id: null,
      p_brand_id: null,
      p_min_price: null,
      p_max_price: null,
      p_sort: sort,
      p_page: 1,
      p_page_size: pageSize,
    })

  try {
    const [newArrivals, bestSelling, trending] = await Promise.all([
      fetch(rpcUrl, { method: 'POST', headers, body: bodyFor('new_arrivals', 12) }),
      fetch(rpcUrl, { method: 'POST', headers, body: bodyFor('homepage_bestselling', 12) }),
      fetch(rpcUrl, { method: 'POST', headers, body: bodyFor('trending', 12) }),
    ])

    const warm = {
      new_arrivals: newArrivals.ok,
      homepage_bestselling: bestSelling.ok,
      trending: trending.ok,
    }

    return json({
      ok: true,
      // Product merge stays on the client (manual pins + HQ rules).
      useClient: true,
      orgSlug: ORG_SLUG,
      warm,
      cacheTtlSec: CACHE_TTL_SEC,
      asOf: new Date().toISOString(),
    })
  } catch {
    return json(
      {
        ok: true,
        useClient: true,
        reason: 'edge_warm_failed',
        orgSlug: ORG_SLUG,
        asOf: new Date().toISOString(),
      },
      200,
      false,
    )
  }
}
