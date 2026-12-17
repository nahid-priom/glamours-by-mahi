/**
 * Client side of /api/storefront/home-feed. Each part is requested once per page load
 * (index.html usually starts it before any JavaScript) and is only used while fresh; after
 * that, or on any failure, callers fall back to their normal direct Supabase request.
 */
import {
  HOME_FEED_PATH,
  type HomeFeedMedia,
  type HomeFeedSection,
  type HomeFeedShell,
  type HomeSectionName,
} from '../../../../shared/storefront-feed'
import { createMicroBatcher } from '@/lib/async/micro-batch'

/** Display metadata (settings, categories, navbar); CDN age included. */
const SHELL_MAX_AGE_MS = 90_000
/** Product data is not cached anywhere; this only bounds the wait for the app to read it. */
const PRODUCT_MAX_AGE_MS = 30_000
const FEED_TIMEOUT_MS = 8_000
const MEDIA_TIMEOUT_MS = 4_000
const MEDIA_CHUNK = 24

export type FeedPartName = 'shell' | HomeSectionName

type FeedPart<T> = { data: T; asOf: number }

type FeedWindow = Window & {
  __sfFeed?: Partial<Record<FeedPartName, Promise<Response>>>
  /** When index.html sent those requests. */
  __sfFeedAt?: number
}

const parts = new Map<FeedPartName, Promise<FeedPart<unknown> | null>>()

async function load(
  response: Promise<Response>,
  requestedAt: number,
): Promise<FeedPart<unknown> | null> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      response.then(async (res) => {
        // A dev server or host without the function answers with index.html.
        if (!res.ok || !res.headers.get('content-type')?.includes('json')) return null
        const age = Number(res.headers.get('age') ?? 0)
        // Age counts from when the request was sent, never from when it was read.
        return { data: (await res.json()) as unknown, asOf: requestedAt - age * 1000 }
      }),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), FEED_TIMEOUT_MS)
      }),
    ])
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export function startHomeFeed(names: FeedPartName[]): void {
  if (typeof window === 'undefined') return
  const { __sfFeed: early, __sfFeedAt: earlyAt } = window as FeedWindow
  for (const name of names) {
    if (parts.has(name)) continue
    const request = early?.[name]
    parts.set(
      name,
      request
        ? load(request, earlyAt ?? Date.now())
        : load(fetch(`${HOME_FEED_PATH}?part=${name}`), Date.now()),
    )
  }
}

async function read<T>(
  pending: Promise<FeedPart<unknown> | null> | undefined,
  maxAgeMs: number,
): Promise<FeedPart<T> | null> {
  const part = (await pending) as FeedPart<T> | null | undefined
  return part && Date.now() - part.asOf < maxAgeMs ? part : null
}

export const readFeedShell = () => read<HomeFeedShell>(parts.get('shell'), SHELL_MAX_AGE_MS)

/** One-shot: a later refetch must go to the database, not replay this response. */
export function readFeedSection(name: HomeSectionName) {
  const pending = parts.get(name)
  if (pending) parts.set(name, Promise.resolve(null))
  return read<HomeFeedSection>(pending, PRODUCT_MAX_AGE_MS)
}

let mediaDisabled = false

/**
 * Shared (CDN cached) signed URLs for published storefront media: many images become one
 * request. Missing entries are signed by the caller exactly as before.
 */
export const loadSharedMediaUrls = createMicroBatcher<{ url: string; expiresAt: number }>(
  async (keys) => {
    const out = new Map<string, { url: string; expiresAt: number }>()
    if (mediaDisabled || typeof window === 'undefined') return out
    // Sorted so identical image sets produce the same CDN cache key.
    const query = [...keys].sort().map((key) => `i=${encodeURIComponent(key)}`).join('&')
    try {
      const res = await fetch(`${HOME_FEED_PATH}?part=media&${query}`, {
        signal: AbortSignal.timeout?.(MEDIA_TIMEOUT_MS),
      })
      if (!res.ok || !res.headers.get('content-type')?.includes('json')) {
        mediaDisabled = true
        return out
      }
      const body = (await res.json()) as HomeFeedMedia
      for (const [key, value] of Object.entries(body.urls)) out.set(key, value)
    } catch {
      mediaDisabled = true
    }
    return out
  },
  { maxBatchSize: MEDIA_CHUNK },
)
