/**
 * Public Homepage data, same origin, CDN cacheable. Runs the storefront's own anonymous
 * Supabase queries (same RLS, same RPCs) and returns their raw results; eligibility,
 * manual/auto merge and pricing stay in the client. Never uses a service key and never
 * reads auth, customer, cart or order data.
 */
import { STOREFRONT_ORG_SLUG } from '../../src/config/catalog.ts'
import { transformOptionsForPreset } from '../../src/lib/images/product-image-presets.ts'
import {
  autoFetchLimit,
  catalogPageArgs,
  CATEGORY_SELECT,
  HOME_SECTIONS,
  priceChangeTimes,
  PRODUCT_SELECT,
  PUBLIC_HOMEPAGE_COLUMNS,
  PUBLIC_NAVBAR_COLUMNS,
  STOREFRONT_ORG_EMBED,
  type HomeFeedMedia,
  type HomeFeedPrice,
  type HomeFeedSection,
  type HomeFeedShell,
  type HomeSectionName,
} from '../../shared/storefront-feed.ts'

export type FeedEnv = { supabaseUrl?: string; anonKey?: string }

type Row = Record<string, unknown>

const BUCKET = 'product-images'
const SIGNED_TTL_SEC = 60 * 60
/** A warm instance hands out the same signed URL for this long, so image caches can hit. */
const SIGNED_REUSE_MS = 10 * 60 * 1000
const MEDIA_MAX_ITEMS = 60

const CACHE = {
  shell: 'public, max-age=0, s-maxage=30, stale-while-revalidate=60',
  media: 'public, max-age=60, s-maxage=600, stale-while-revalidate=300',
}

const signedUrls = new Map<string, { url: string; signedAt: number }>()

function json(body: unknown, cacheControl = 'no-store', status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': cacheControl,
    },
  })
}

function createRest(supabaseUrl: string, anonKey: string) {
  const base = supabaseUrl.replace(/\/$/, '')
  const headers = {
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
    'Content-Type': 'application/json',
  }
  const request = async (path: string, body?: unknown): Promise<unknown> => {
    const res = await fetch(`${base}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    if (!res.ok) throw new Error(`upstream_${res.status}`)
    return res.json()
  }
  return {
    base,
    select: (table: string, params: Record<string, string>) =>
      request(`/rest/v1/${table}?${new URLSearchParams(params)}`) as Promise<Row[]>,
    rpc: (fn: string, args: object) => request(`/rest/v1/rpc/${fn}`, args),
    storage: (path: string, body: object) => request(`/storage/v1/${path}`, body),
  }
}

type Rest = ReturnType<typeof createRest>

const compact = (select: string) => select.replace(/\s+/g, '')

const orgScope = {
  'organizations.slug': `eq.${STOREFRONT_ORG_SLUG}`,
  'organizations.deleted_at': 'is.null',
}

function withoutOrg(row: Row | undefined): Row | null {
  if (!row) return null
  const copy = { ...row }
  delete copy.organizations
  return copy
}

async function settingsRow(rest: Rest): Promise<Row | null> {
  const rows = await rest.select('website_homepage_settings', {
    select: compact(`${PUBLIC_HOMEPAGE_COLUMNS}, ${STOREFRONT_ORG_EMBED}`),
    ...orgScope,
    limit: '1',
  })
  return withoutOrg(rows[0])
}

async function shell(rest: Rest): Promise<HomeFeedShell> {
  const [settings, categories, navbar] = await Promise.all([
    settingsRow(rest).catch(() => null),
    rest
      .select('categories', {
        select: compact(`${CATEGORY_SELECT}, ${STOREFRONT_ORG_EMBED}`),
        is_active: 'eq.true',
        deleted_at: 'is.null',
        order: 'sort_order.asc',
        ...orgScope,
      })
      .catch(() => null),
    rest
      .select('website_navbar_settings', {
        select: compact(`${PUBLIC_NAVBAR_COLUMNS}, ${STOREFRONT_ORG_EMBED}`),
        ...orgScope,
        limit: '1',
      })
      .then((rows) => withoutOrg(rows[0]))
      .catch(() => null),
  ])
  return { settings, categories, navbar }
}

async function pinnedRows(rest: Rest, ids: string[]) {
  if (ids.length === 0) return { rows: [] as Row[], fulfillment: null, nextPriceChangeAt: null }
  const orgs = await rest.select('organizations', {
    select: 'id',
    slug: `eq.${STOREFRONT_ORG_SLUG}`,
    deleted_at: 'is.null',
    limit: '1',
  })
  const orgId = String(orgs[0]?.id ?? '')
  if (!orgId) throw new Error('org_not_found')

  const [rows, context] = await Promise.all([
    rest.select('products', {
      select: compact(PRODUCT_SELECT),
      organization_id: `eq.${orgId}`,
      id: `in.(${ids.join(',')})`,
      // Same publication gates as applyPublicationFilters in the client repository.
      deleted_at: 'is.null',
      is_active: 'eq.true',
      is_public_visible: 'eq.true',
      or: '(status.eq.active,status.is.null)',
      published_at: 'not.is.null',
    }),
    rest.rpc('get_storefront_fulfillment_context', { p_org_id: orgId }) as Promise<
      HomeFeedSection['fulfillment']
    >,
  ])
  const wanted = new Set(ids)
  return {
    rows,
    nextPriceChangeAt: priceChangeTimes(context?.prices ?? [])[0] ?? null,
    fulfillment: {
      branch_id: context?.branch_id ?? null,
      saleable_location_ids: context?.saleable_location_ids ?? [],
      prices: (context?.prices ?? []).filter((p: HomeFeedPrice) => wanted.has(p.product_id)),
    },
  }
}

const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

async function section(rest: Rest, name: HomeSectionName): Promise<HomeFeedSection> {
  const config = HOME_SECTIONS[name]
  const settings = await settingsRow(rest)
  if (!settings || settings[config.enabledColumn] === false) {
    return { rpc: null, productIds: [], rows: [], fulfillment: null }
  }
  const pins = settings[config.idsColumn]
  const ids = (Array.isArray(pins) ? pins : []).map((id) => String(id).trim()).filter(Boolean)
  const productIds = ids.slice(0, 48).filter((id) => UUID_RE.test(id))

  // Featured only needs the newest listing when nothing is pinned (rare otherwise).
  const needsRpc = name !== 'featured' || ids.length === 0
  const args = catalogPageArgs({
    orgSlug: STOREFRONT_ORG_SLUG,
    sort: config.sort,
    pageSize: name === 'featured' ? config.limit : autoFetchLimit(config.limit, ids.length),
  })

  const [data, pinned] = await Promise.all([
    needsRpc ? rest.rpc('get_storefront_catalog_page', args) : null,
    pinnedRows(rest, productIds),
  ])
  return { rpc: needsRpc ? { args, data } : null, productIds, ...pinned }
}

/** Keep only paths that belong to published storefront media. */
async function publishedPaths(rest: Rest, paths: string[]): Promise<Set<string>> {
  const list = `in.(${paths.map((p) => `"${p.replace(/["\\]/g, '')}"`).join(',')})`
  const [products, categories] = await Promise.all([
    rest
      .select('product_images', {
        select: 'storage_path,products!inner(id)',
        storage_path: list,
        deleted_at: 'is.null',
        'products.deleted_at': 'is.null',
        'products.is_active': 'eq.true',
        'products.is_public_visible': 'eq.true',
        'products.published_at': 'not.is.null',
      })
      .catch(() => [] as Row[]),
    rest
      .select('categories', {
        select: `image_url,${compact(STOREFRONT_ORG_EMBED)}`,
        image_url: list,
        is_active: 'eq.true',
        deleted_at: 'is.null',
        ...orgScope,
      })
      .catch(() => [] as Row[]),
  ])
  return new Set([
    ...products.map((r) => String(r.storage_path)),
    ...categories.map((r) => String(r.image_url)),
  ])
}

async function media(rest: Rest, items: string[]): Promise<HomeFeedMedia> {
  const now = Date.now()
  const urls: HomeFeedMedia['urls'] = {}
  const requested: Array<{ key: string; preset: string; path: string }> = []

  for (const key of items.slice(0, MEDIA_MAX_ITEMS)) {
    const split = key.indexOf('|')
    const preset = key.slice(0, split)
    const path = key.slice(split + 1)
    if (split < 1 || !path || path.includes('..')) continue
    if (!['original', 'thumb', 'card', 'premium'].includes(preset)) continue
    requested.push({ key, preset, path })
  }
  if (requested.length === 0) return { urls }

  const allowed = await publishedPaths(rest, [...new Set(requested.map((m) => m.path))])
  const toSign = requested.filter((m) => {
    if (!allowed.has(m.path)) return false
    const hit = signedUrls.get(m.key)
    if (!hit || now - hit.signedAt > SIGNED_REUSE_MS) return true
    urls[m.key] = { url: hit.url, expiresAt: hit.signedAt + SIGNED_TTL_SEC * 1000 }
    return false
  })

  const remember = (key: string, signed: string) => {
    const url = `${rest.base}/storage/v1${signed}`
    signedUrls.set(key, { url, signedAt: now })
    urls[key] = { url, expiresAt: now + SIGNED_TTL_SEC * 1000 }
  }

  const plain = toSign.filter((m) => m.preset === 'original')
  const sized = toSign.filter((m) => m.preset !== 'original')

  await Promise.all([
    plain.length
      ? rest
          .storage(`object/sign/${BUCKET}`, {
            expiresIn: SIGNED_TTL_SEC,
            paths: plain.map((m) => m.path),
          })
          .then((rows) => {
            for (const row of rows as Array<{
              path?: string
              signedURL?: string
              error?: string | null
            }>) {
              if (row.error || !row.signedURL || !row.path) continue
              remember(`original|${row.path}`, row.signedURL)
            }
          })
          .catch(() => {})
      : null,
    ...sized.map((m) =>
      rest
        .storage(`object/sign/${BUCKET}/${m.path.split('/').map(encodeURIComponent).join('/')}`, {
          expiresIn: SIGNED_TTL_SEC,
          transform: transformOptionsForPreset(m.preset as 'thumb' | 'card' | 'premium'),
        })
        .then((row) => {
          const signed = (row as { signedURL?: string }).signedURL
          if (signed) remember(m.key, signed)
        })
        // The client signs anything missing here itself.
        .catch(() => {}),
    ),
  ])
  return { urls }
}

export async function handleHomeFeed(request: Request, env: FeedEnv): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return json({ error: 'method_not_allowed' }, 'no-store', 405)
  }
  if (!env.supabaseUrl || !env.anonKey) return json({ error: 'not_configured' }, 'no-store', 503)

  const rest = createRest(env.supabaseUrl, env.anonKey)
  const params = new URL(request.url, 'http://localhost').searchParams
  const part = params.get('part') ?? ''

  try {
    if (part === 'shell') {
      const body = await shell(rest)
      const complete = Boolean(body.settings && body.categories && body.navbar)
      return json(body, complete ? CACHE.shell : 'no-store')
    }
    if (part === 'media') {
      const body = await media(rest, params.getAll('i'))
      return json(body, Object.keys(body.urls).length ? CACHE.media : 'no-store')
    }
    if (Object.hasOwn(HOME_SECTIONS, part)) {
      // Stock, availability, price and discounts: never stored by CDN or browser.
      return json(await section(rest, part as HomeSectionName))
    }
    return json({ error: 'unknown_part' }, 'no-store', 400)
  } catch {
    return json({ error: 'upstream_failed' }, 'no-store', 502)
  }
}
