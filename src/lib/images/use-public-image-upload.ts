import { useCallback, useEffect, useRef, useState } from 'react'
import {
  optimizePublicImageFile,
  revokeOptimizedPreview,
  type OptimizedPublicImage,
} from './optimize-public-image'
import type { PublicImageProfile } from './public-image-policy'

type Options = {
  profile?: PublicImageProfile
  onOptimized?: (result: OptimizedPublicImage) => void | Promise<void>
}

/**
 * Admin-only hook: pick file → worker AVIF compress → optional upload callback.
 */
export function usePublicImageUpload(options: Options = {}) {
  const profile = options.profile ?? 'productCard'
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<OptimizedPublicImage | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const resultRef = useRef<OptimizedPublicImage | null>(null)

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
      revokeOptimizedPreview(resultRef.current)
    }
  }, [])

  const clear = useCallback(() => {
    revokeOptimizedPreview(resultRef.current)
    resultRef.current = null
    setResult(null)
    setError(null)
  }, [])

  const processFile = useCallback(
    async (file: File | null) => {
      if (!file) return null
      setError(null)
      abortRef.current?.abort()
      const ac = new AbortController()
      abortRef.current = ac
      setBusy(true)
      try {
        const optimized = await optimizePublicImageFile(file, profile, ac.signal)
        revokeOptimizedPreview(resultRef.current)
        resultRef.current = optimized
        setResult(optimized)
        await options.onOptimized?.(optimized)
        return optimized
      } catch (e) {
        if ((e as Error).name === 'AbortError') return null
        const message = e instanceof Error ? e.message : 'Image optimization failed'
        setError(message)
        return null
      } finally {
        setBusy(false)
      }
    },
    [options, profile],
  )

  return {
    busy,
    error,
    result,
    processFile,
    clear,
    setError,
  }
}
