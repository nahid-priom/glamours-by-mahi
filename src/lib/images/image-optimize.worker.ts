/// <reference lib="webworker" />
/**
 * Web Worker: decode → resize → AVIF encode via @jsquash (WASM).
 * Loaded only from admin upload flows — never on the public storefront shell.
 */
import encode from '@jsquash/avif/encode'
import resize from '@jsquash/resize'
import {
  PUBLIC_IMAGE_MAX_BYTES,
  PUBLIC_IMAGE_PROFILES,
  type PublicImageProfile,
} from './public-image-policy'

export type OptimizeWorkerRequest = {
  id: string
  buffer: ArrayBuffer
  mimeType: string
  profile: PublicImageProfile
  fileName: string
}

export type OptimizeWorkerResponse =
  | {
      id: string
      ok: true
      buffer: ArrayBuffer
      mime: 'image/avif' | 'image/webp'
      bytes: number
      width: number
      height: number
      originalBytes: number
      quality: number
    }
  | {
      id: string
      ok: false
      error: string
    }

async function decodeBitmap(buffer: ArrayBuffer, mimeType: string): Promise<ImageData> {
  const blob = new Blob([buffer], { type: mimeType || 'image/jpeg' })
  const bitmap = await createImageBitmap(blob)
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('2D context unavailable in worker')
    ctx.drawImage(bitmap, 0, 0)
    return ctx.getImageData(0, 0, bitmap.width, bitmap.height)
  } finally {
    bitmap.close()
  }
}

async function encodeAvif(image: ImageData, quality: number): Promise<ArrayBuffer> {
  // @jsquash/avif quality is 0–100
  const q = Math.round(Math.min(100, Math.max(15, quality * 100)))
  return encode(image, { quality: q })
}

async function encodeWebpFallback(image: ImageData, quality: number): Promise<ArrayBuffer> {
  const canvas = new OffscreenCanvas(image.width, image.height)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D context unavailable')
  ctx.putImageData(image, 0, 0)
  const blob = await canvas.convertToBlob({
    type: 'image/webp',
    quality: Math.min(0.92, Math.max(0.2, quality)),
  })
  return blob.arrayBuffer()
}

async function optimize(req: OptimizeWorkerRequest): Promise<OptimizeWorkerResponse> {
  const profile = PUBLIC_IMAGE_PROFILES[req.profile] ?? PUBLIC_IMAGE_PROFILES.productCard
  const originalBytes = req.buffer.byteLength
  let image = await decodeBitmap(req.buffer, req.mimeType)

  const scale = Math.min(
    1,
    profile.maxWidth / image.width,
    profile.maxHeight / image.height,
  )
  if (scale < 0.999) {
    const w = Math.max(1, Math.round(image.width * scale))
    const h = Math.max(1, Math.round(image.height * scale))
    image = await resize(image, { width: w, height: h })
  }

  let quality = profile.preferQuality
  let width = image.width
  let height = image.height

  for (let attempt = 0; attempt < 12; attempt++) {
    try {
      const encoded = await encodeAvif(image, quality)
      if (encoded.byteLength <= PUBLIC_IMAGE_MAX_BYTES) {
        return {
          id: req.id,
          ok: true,
          buffer: encoded,
          mime: 'image/avif',
          bytes: encoded.byteLength,
          width,
          height,
          originalBytes,
          quality,
        }
      }
    } catch {
      /* try lower quality / webp */
    }

    quality = Math.max(0.18, quality - 0.05)
    if (attempt >= 3) {
      width = Math.max(160, Math.round(width * 0.85))
      height = Math.max(120, Math.round(height * 0.85))
      image = await resize(image, { width, height })
    }
  }

  // WebP fallback via OffscreenCanvas
  quality = profile.preferQuality
  width = image.width
  height = image.height
  for (let attempt = 0; attempt < 10; attempt++) {
    const encoded = await encodeWebpFallback(image, quality)
    if (encoded.byteLength <= PUBLIC_IMAGE_MAX_BYTES) {
      return {
        id: req.id,
        ok: true,
        buffer: encoded,
        mime: 'image/webp',
        bytes: encoded.byteLength,
        width,
        height,
        originalBytes,
        quality,
      }
    }
    quality = Math.max(0.15, quality - 0.06)
    width = Math.max(160, Math.round(width * 0.85))
    height = Math.max(120, Math.round(height * 0.85))
    image = await resize(image, { width, height })
  }

  return {
    id: req.id,
    ok: false,
    error: 'Could not compress image under 50 KB without unacceptable quality loss.',
  }
}

self.onmessage = async (event: MessageEvent<OptimizeWorkerRequest>) => {
  try {
    const result = await optimize(event.data)
    if (result.ok) {
      ;(self as DedicatedWorkerGlobalScope).postMessage(result, [result.buffer])
    } else {
      ;(self as DedicatedWorkerGlobalScope).postMessage(result)
    }
  } catch (e) {
    ;(self as DedicatedWorkerGlobalScope).postMessage({
      id: event.data.id,
      ok: false,
      error: e instanceof Error ? e.message : 'Image optimization failed',
    } satisfies OptimizeWorkerResponse)
  }
}
