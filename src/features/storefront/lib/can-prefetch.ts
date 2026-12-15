/**
 * Guard speculative storefront prefetch so it never competes with critical
 * cold-load work on slow networks or data-saver devices.
 */
export function canSpeculativePrefetch(): boolean {
  if (typeof navigator === 'undefined') return false
  const conn = (navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string }
  }).connection
  if (conn?.saveData) return false
  const type = conn?.effectiveType
  if (type === 'slow-2g' || type === '2g') return false
  return true
}
