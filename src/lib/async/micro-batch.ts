/**
 * Collects keys requested within a short window (default: same macrotask) and loads them
 * with as few `runBatch` calls as possible. Each caller receives results for its own keys.
 * Failures reject only the callers of that batch; nothing is cached here.
 */
export function createMicroBatcher<V>(
  runBatch: (keys: string[]) => Promise<Map<string, V>>,
  options: { maxBatchSize?: number; waitMs?: number } = {},
) {
  const maxBatchSize = options.maxBatchSize ?? 100
  const waitMs = options.waitMs ?? 0

  let queue: Array<{
    keys: string[]
    resolve: (value: Map<string, V>) => void
    reject: (reason: unknown) => void
  }> = []
  let timer: ReturnType<typeof setTimeout> | null = null

  const flush = () => {
    timer = null
    const waiting = queue
    queue = []
    const unique = [...new Set(waiting.flatMap((w) => w.keys))]
    const chunks: string[][] = []
    for (let i = 0; i < unique.length; i += maxBatchSize) {
      chunks.push(unique.slice(i, i + maxBatchSize))
    }
    // Each caller waits only for the chunks that contain its keys.
    const chunkResults = chunks.map((chunk) => runBatch(chunk))
    for (const w of waiting) {
      const mine = new Set(w.keys)
      const relevant = chunkResults.filter((_, i) => chunks[i].some((k) => mine.has(k)))
      Promise.all(relevant)
        .then((maps) => {
          const out = new Map<string, V>()
          for (const m of maps) for (const k of w.keys) if (m.has(k)) out.set(k, m.get(k) as V)
          w.resolve(out)
        })
        .catch(w.reject)
    }
  }

  return function load(keys: string[]): Promise<Map<string, V>> {
    const wanted = [...new Set(keys.filter(Boolean))]
    if (wanted.length === 0) return Promise.resolve(new Map())
    return new Promise((resolve, reject) => {
      queue.push({ keys: wanted, resolve, reject })
      if (!timer) timer = setTimeout(flush, waitMs)
    })
  }
}
