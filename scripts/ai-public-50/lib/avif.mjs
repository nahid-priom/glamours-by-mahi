/**
 * Shared AVIF derivative builder for Public 50 publish path.
 * Targets: thumb 320, card 640, detail 1024–1200.
 */
export async function buildAvifDerivatives(inputBuffer, options = {}) {
  const sharp = (await import('sharp')).default
  const image = sharp(inputBuffer, { failOn: 'none' }).rotate()
  const meta = await image.metadata()

  const specs = [
    { key: 'thumb', width: 320, quality: options.thumbQuality ?? 55 },
    { key: 'card', width: 640, quality: options.cardQuality ?? 62 },
    { key: 'detail', width: 1200, quality: options.detailQuality ?? 72 },
  ]

  const out = {}
  for (const spec of specs) {
    let quality = spec.quality
    let buf = await sharp(inputBuffer, { failOn: 'none' })
      .rotate()
      .resize({ width: spec.width, height: undefined, fit: 'inside', withoutEnlargement: true })
      .avif({ quality, effort: 4 })
      .toBuffer()

    // Adaptive: if still large, nudge quality down once (never below 40).
    const maxBytes =
      spec.key === 'thumb' ? 20_000 : spec.key === 'card' ? 50_000 : 180_000
    if (buf.byteLength > maxBytes && quality > 40) {
      quality = Math.max(40, quality - 10)
      buf = await sharp(inputBuffer, { failOn: 'none' })
        .rotate()
        .resize({ width: spec.width, height: undefined, fit: 'inside', withoutEnlargement: true })
        .avif({ quality, effort: 4 })
        .toBuffer()
    }

    const sniff = buf.subarray(4, 8).toString('ascii')
    if (sniff !== 'ftyp') {
      throw new Error(`AVIF output for ${spec.key} missing ftyp box`)
    }

    out[spec.key] = {
      buffer: buf,
      bytes: buf.byteLength,
      width: spec.width,
      quality,
      mime: 'image/avif',
      ext: 'avif',
    }
  }

  return {
    sourceWidth: meta.width ?? null,
    sourceHeight: meta.height ?? null,
    derivatives: out,
  }
}
