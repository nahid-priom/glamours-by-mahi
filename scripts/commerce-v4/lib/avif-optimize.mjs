/**
 * Adaptive AVIF (WebP fallback) encoder for GGBM public raster media.
 * Target: ≤ 49,999 bytes with profile-aware resize.
 */
import { createHash } from 'node:crypto'
import sharp from 'sharp'

export const MAX_PUBLIC_BYTES = 49_999

/** @typedef {'productThumb'|'productCard'|'productDetail'|'desktopHero'|'mobileHero'|'promoBanner'|'category'|'collection'|'logo'|'decorative'} ImageProfile */

/** @type {Record<ImageProfile, { maxWidth: number, maxHeight: number, preferQuality: number }>} */
export const PROFILES = {
  productThumb: { maxWidth: 320, maxHeight: 400, preferQuality: 55 },
  productCard: { maxWidth: 480, maxHeight: 600, preferQuality: 52 },
  productDetail: { maxWidth: 800, maxHeight: 1000, preferQuality: 50 },
  desktopHero: { maxWidth: 1440, maxHeight: 720, preferQuality: 48 },
  mobileHero: { maxWidth: 768, maxHeight: 480, preferQuality: 48 },
  promoBanner: { maxWidth: 960, maxHeight: 480, preferQuality: 48 },
  category: { maxWidth: 400, maxHeight: 400, preferQuality: 50 },
  collection: { maxWidth: 640, maxHeight: 640, preferQuality: 50 },
  logo: { maxWidth: 256, maxHeight: 256, preferQuality: 60 },
  decorative: { maxWidth: 400, maxHeight: 200, preferQuality: 45 },
}

/**
 * @param {Buffer} input
 * @param {ImageProfile} profileName
 * @param {{ maxBytes?: number, allowWebpFallback?: boolean }} [opts]
 */
export async function optimizeToPublicRaster(input, profileName, opts = {}) {
  const maxBytes = opts.maxBytes ?? MAX_PUBLIC_BYTES
  const allowWebpFallback = opts.allowWebpFallback !== false
  const profile = PROFILES[profileName] ?? PROFILES.productCard

  const base = sharp(input, { failOn: 'none' }).rotate()
  const meta = await base.metadata()
  let width = meta.width || profile.maxWidth
  let height = meta.height || profile.maxHeight

  const scale = Math.min(1, profile.maxWidth / width, profile.maxHeight / height)
  width = Math.max(1, Math.round(width * scale))
  height = Math.max(1, Math.round(height * scale))

  const hasAlpha = Boolean(meta.hasAlpha)

  /** @param {'avif'|'webp'} format @param {number} quality @param {number} w @param {number} h */
  async function encode(format, quality, w, h) {
    let pipeline = sharp(input, { failOn: 'none' }).rotate().resize({
      width: w,
      height: h,
      fit: 'inside',
      withoutEnlargement: true,
    })
    if (format === 'avif') {
      pipeline = pipeline.avif({ quality, effort: 4, chromaSubsampling: hasAlpha ? '4:4:4' : '4:2:0' })
    } else {
      pipeline = pipeline.webp({ quality, alphaQuality: quality, effort: 4 })
    }
    const buf = await pipeline.toBuffer()
    const outMeta = await sharp(buf).metadata()
    return {
      buffer: buf,
      bytes: buf.length,
      width: outMeta.width ?? w,
      height: outMeta.height ?? h,
      format,
      mime: format === 'avif' ? 'image/avif' : 'image/webp',
      quality,
    }
  }

  function assertAvif(buf) {
    if (buf.subarray(4, 8).toString('ascii') !== 'ftyp') {
      throw new Error('AVIF encode missing ftyp box')
    }
  }

  let w = width
  let h = height
  let best = null

  for (let attempt = 0; attempt < 12; attempt++) {
    let q = profile.preferQuality - attempt * 4
    if (q < 20) q = 20

    let candidate = await encode('avif', q, w, h)
    try {
      assertAvif(candidate.buffer)
    } catch {
      candidate = null
    }

    if (candidate && candidate.bytes <= maxBytes) {
      return {
        ...candidate,
        originalWidth: meta.width ?? null,
        originalHeight: meta.height ?? null,
        originalFormat: meta.format ?? null,
        profile: profileName,
        ok: true,
        exception: null,
      }
    }

    if (candidate && (!best || candidate.bytes < best.bytes)) best = candidate

    // Shrink dimensions if still over budget
    if (attempt >= 3) {
      w = Math.max(160, Math.round(w * 0.85))
      h = Math.max(120, Math.round(h * 0.85))
    }
  }

  if (allowWebpFallback) {
    w = width
    h = height
    for (let attempt = 0; attempt < 10; attempt++) {
      let q = profile.preferQuality - attempt * 5
      if (q < 18) q = 18
      const candidate = await encode('webp', q, w, h)
      if (candidate.bytes <= maxBytes) {
        return {
          ...candidate,
          originalWidth: meta.width ?? null,
          originalHeight: meta.height ?? null,
          originalFormat: meta.format ?? null,
          profile: profileName,
          ok: true,
          exception: 'avif_over_budget_used_webp',
        }
      }
      if (!best || candidate.bytes < best.bytes) best = candidate
      w = Math.max(160, Math.round(w * 0.85))
      h = Math.max(120, Math.round(h * 0.85))
    }
  }

  return {
    ...(best ?? {
      buffer: input,
      bytes: input.length,
      width: meta.width,
      height: meta.height,
      format: meta.format,
      mime: 'application/octet-stream',
      quality: null,
    }),
    originalWidth: meta.width ?? null,
    originalHeight: meta.height ?? null,
    originalFormat: meta.format ?? null,
    profile: profileName,
    ok: false,
    exception: 'cannot_meet_size_without_unacceptable_degradation',
  }
}

export function contentHashHex(buf) {
  return createHash('sha256').update(buf).digest('hex').slice(0, 16)
}
