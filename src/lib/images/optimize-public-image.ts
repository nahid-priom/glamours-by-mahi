import {
  PUBLIC_IMAGE_MAX_BYTES,
  validateOptimizedPublicImage,
  validatePublicImageSource,
  type PublicImageProfile,
} from './public-image-policy'
import type { OptimizeWorkerRequest, OptimizeWorkerResponse } from './image-optimize.worker'

export type OptimizedPublicImage = {
  file: File
  mime: 'image/avif' | 'image/webp'
  bytes: number
  originalBytes: number
  width: number
  height: number
  previewUrl: string
  contentHash: string
}

let worker: Worker | null = null
let seq = 0
const pending = new Map<
  string,
  { resolve: (v: OptimizeWorkerResponse) => void; reject: (e: Error) => void }
>()

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./image-optimize.worker.ts', import.meta.url), {
      type: 'module',
    })
    worker.onmessage = (event: MessageEvent<OptimizeWorkerResponse>) => {
      const job = pending.get(event.data.id)
      if (!job) return
      pending.delete(event.data.id)
      job.resolve(event.data)
    }
    worker.onerror = (err) => {
      for (const [, job] of pending) {
        job.reject(new Error(err.message || 'Image worker failed'))
      }
      pending.clear()
      worker?.terminate()
      worker = null
    }
  }
  return worker
}

async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buffer)
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 16)
}

/**
 * Compress a user-selected image in a Web Worker (AVIF preferred).
 * Call only from admin / website-settings upload UIs.
 */
export async function optimizePublicImageFile(
  file: File,
  profile: PublicImageProfile = 'productCard',
  signal?: AbortSignal,
): Promise<OptimizedPublicImage> {
  const sourceError = validatePublicImageSource(file)
  if (sourceError) throw new Error(sourceError)

  // Already compliant AVIF/WebP under budget — skip re-encode
  if (
    (file.type === 'image/avif' || file.type === 'image/webp') &&
    file.size <= PUBLIC_IMAGE_MAX_BYTES
  ) {
    const buffer = await file.arrayBuffer()
    const hash = await sha256Hex(buffer)
    const previewUrl = URL.createObjectURL(file)
    return {
      file,
      mime: file.type as 'image/avif' | 'image/webp',
      bytes: file.size,
      originalBytes: file.size,
      width: 0,
      height: 0,
      previewUrl,
      contentHash: hash,
    }
  }

  const id = `img-${++seq}`
  const buffer = await file.arrayBuffer()

  const response = await new Promise<OptimizeWorkerResponse>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'))
      return
    }
    const onAbort = () => {
      pending.delete(id)
      reject(new DOMException('Aborted', 'AbortError'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
    pending.set(id, {
      resolve: (v) => {
        signal?.removeEventListener('abort', onAbort)
        resolve(v)
      },
      reject: (e) => {
        signal?.removeEventListener('abort', onAbort)
        reject(e)
      },
    })
    const payload: OptimizeWorkerRequest = {
      id,
      buffer,
      mimeType: file.type,
      profile,
      fileName: file.name,
    }
    getWorker().postMessage(payload, [buffer])
  })

  if (!response.ok) throw new Error(response.error)

  const outName = file.name.replace(/\.[^.]+$/, '') + (response.mime === 'image/avif' ? '.avif' : '.webp')
  const outFile = new File([response.buffer], outName, { type: response.mime })
  const optimizedError = validateOptimizedPublicImage(outFile)
  if (optimizedError) throw new Error(optimizedError)

  const hash = await sha256Hex(response.buffer)
  return {
    file: outFile,
    mime: response.mime,
    bytes: response.bytes,
    originalBytes: response.originalBytes,
    width: response.width,
    height: response.height,
    previewUrl: URL.createObjectURL(outFile),
    contentHash: hash,
  }
}

export function revokeOptimizedPreview(result: OptimizedPublicImage | null | undefined) {
  if (result?.previewUrl) URL.revokeObjectURL(result.previewUrl)
}
