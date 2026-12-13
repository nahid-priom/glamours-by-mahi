#!/usr/bin/env node
/**
 * GGBM Commerce V4 — AVIF optimization helper.
 * Converts local image files to AVIF without deleting originals.
 *
 * Usage:
 *   node scripts/commerce-v4/optimize-to-avif.mjs <input> [output.avif] [--quality=70]
 *
 * Does not upload to Storage; pair with Media Center / admin upload workflows.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const flags = Object.fromEntries(
  process.argv
    .slice(2)
    .filter((a) => a.startsWith('--'))
    .map((a) => {
      const [k, v] = a.replace(/^--/, '').split('=')
      return [k, v ?? 'true']
    }),
)

const input = args[0]
if (!input) {
  console.error('Usage: node scripts/commerce-v4/optimize-to-avif.mjs <input> [output.avif]')
  process.exit(1)
}

const quality = Number(flags.quality ?? 70)
const output =
  args[1] ??
  path.join(path.dirname(input), `${path.basename(input, path.extname(input))}.avif`)

const sharp = (await import('sharp')).default
const buf = await fs.readFile(input)
const meta = await sharp(buf).rotate().metadata()
const out = await sharp(buf)
  .rotate()
  .avif({ quality, effort: 4 })
  .toBuffer()

await fs.writeFile(output, out)

const sniff = out.subarray(4, 8).toString('ascii')
if (sniff !== 'ftyp') {
  console.error('Refusing to claim AVIF: missing ftyp box')
  process.exit(2)
}

console.log(
  JSON.stringify(
    {
      input,
      output,
      inputBytes: buf.length,
      outputBytes: out.length,
      width: meta.width,
      height: meta.height,
      format: 'avif',
      mime: 'image/avif',
    },
    null,
    2,
  ),
)
