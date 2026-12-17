/**
 * In-flight request sharing: concurrent callers with the same key get the same pending
 * promise, so an equivalent read runs once. The entry is removed as soon as the promise
 * settles (success OR failure) — results and errors are never cached here, so this never
 * serves stale data and a failed request can be retried immediately.
 */
export function createInflightRegistry<T>() {
  const inflight = new Map<string, Promise<T>>()

  return function shareInflight(key: string, run: () => Promise<T>): Promise<T> {
    const existing = inflight.get(key)
    if (existing) return existing
    const pending = run().finally(() => {
      if (inflight.get(key) === pending) inflight.delete(key)
    })
    inflight.set(key, pending)
    return pending
  }
}
