/**
 * Production storefront image migration → AVIF ≤50KB.
 *
 * Discovers website-media + product-images references, optimizes, uploads
 * content-hashed paths, updates DB, writes reports/ + rollback manifest.
 *
 * Env: SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (from .env.local)
 * Flags: --dry-run  --limit=N  --skip-products  --products-only  --website-only
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { optimizeToPublicRaster, contentHashHex, MAX_PUBLIC_BYTES } from './lib/avif-optimize.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '../..')
const reportsDir = path.join(root, 'reports')

function loadEnvFile(filePath) {
  return fs
    .readFile(filePath, 'utf8')
    .then((text) => {
      for (const line of text.split(/\r?\n/)) {
        const m = line.match(/^([^#=]+)=(.*)$/)
        if (!m) continue
        const key = m[1].trim()
        let val = m[2].trim()
        if (
          (val.startsWith('"') && val.endsWith('"')) ||
          (val.startsWith("'") && val.endsWith("'"))
        ) {
          val = val.slice(1, -1)
        }
        if (!process.env[key]) process.env[key] = val
      }
    })
    .catch(() => {})
}

await loadEnvFile(path.join(root, '.env.local'))
await loadEnvFile(path.join(root, '.env'))

const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) {
  console.error('Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

const flags = Object.fromEntries(
  process.argv
    .slice(2)
    .filter((a) => a.startsWith('--'))
    .map((a) => {
      const [k, v] = a.replace(/^--/, '').split('=')
      return [k, v ?? 'true']
    }),
)
const dryRun = flags['dry-run'] === 'true'
const limit = flags.limit ? Number(flags.limit) : Infinity
const skipProducts = flags['skip-products'] === 'true' || flags['website-only'] === 'true'
const productsOnly = flags['products-only'] === 'true'

const supabase = createClient(url, key, { auth: { persistSession: false } })

await fs.mkdir(reportsDir, { recursive: true })
const checkpointPath = path.join(reportsDir, 'image-migration-checkpoint.json')
const reportPath = path.join(reportsDir, 'image-migration-report.json')
const rollbackPath = path.join(reportsDir, 'image-migration-rollback.json')

/** @type {Record<string, any>} */
let checkpoint = { done: {}, hashReuse: {} }
try {
  checkpoint = JSON.parse(await fs.readFile(checkpointPath, 'utf8'))
} catch {
  /* fresh */
}

const reportRows = []
const rollback = []

async function downloadStorage(bucket, storagePath) {
  const { data, error } = await supabase.storage.from(bucket).download(storagePath)
  if (error) throw error
  const ab = await data.arrayBuffer()
  return Buffer.from(ab)
}

async function uploadOptimized(bucket, storagePath, buffer, mime) {
  if (dryRun) return { path: storagePath }
  const { error } = await supabase.storage.from(bucket).upload(storagePath, buffer, {
    contentType: mime,
    cacheControl: '31536000',
    upsert: false,
  })
  if (error && !String(error.message || error).includes('already exists')) throw error
  return { path: storagePath }
}

function profileFor(kind) {
  if (kind.includes('mobile')) return 'mobileHero'
  if (kind.includes('hero') || kind.includes('desktop')) return 'desktopHero'
  if (kind.includes('promo') || kind.includes('banner')) return 'promoBanner'
  if (kind.includes('category')) return 'category'
  if (kind.includes('product')) return 'productCard'
  if (kind.includes('logo') || kind.includes('navbar') || kind.includes('icon')) return 'logo'
  return 'productCard'
}

/**
 * @param {{
 *   entity: string
 *   entityId: string
 *   field: string
 *   bucket: string
 *   path: string
 *   kind: string
 *   update: (newPath: string) => Promise<void>
 * }} job
 */
async function migrateOne(job) {
  const key = `${job.bucket}:${job.path}`
  if (checkpoint.done[key]) {
    reportRows.push({ ...checkpoint.done[key], status: 'skipped_checkpoint' })
    return
  }

  const original = await downloadStorage(job.bucket, job.path)
  if (original.length <= MAX_PUBLIC_BYTES) {
    // Still convert non-AVIF oversized-policy: if already small AVIF/webp keep
    const sniff = original.subarray(4, 8).toString('ascii')
    if (sniff === 'ftyp' || job.path.endsWith('.avif') || job.path.endsWith('.webp')) {
      const row = {
        entity: job.entity,
        entityId: job.entityId,
        field: job.field,
        existingPath: job.path,
        existingUrl: null,
        originalBytes: original.length,
        status: 'already_compliant',
        optimizedBytes: original.length,
      }
      checkpoint.done[key] = row
      reportRows.push(row)
      return
    }
  }

  const optimized = await optimizeToPublicRaster(original, profileFor(job.kind))
  const hash = contentHashHex(optimized.buffer)
  const ext = optimized.format === 'avif' ? 'avif' : 'webp'
  const dir = job.path.includes('/') ? job.path.slice(0, job.path.lastIndexOf('/')) : ''
  const newPath = `${dir}/opt-${hash}.${ext}`.replace(/^\//, '')

  if (checkpoint.hashReuse[hash]) {
    const reused = checkpoint.hashReuse[hash]
    if (!dryRun) await job.update(reused)
    const row = {
      entity: job.entity,
      entityId: job.entityId,
      field: job.field,
      existingPath: job.path,
      newPath: reused,
      contentHash: hash,
      originalBytes: original.length,
      optimizedBytes: optimized.bytes,
      status: 'reused_duplicate',
      verification: 'pending',
    }
    rollback.push({ ...row, restorePath: job.path })
    checkpoint.done[key] = row
    reportRows.push(row)
    return
  }

  if (!optimized.ok) {
    const row = {
      entity: job.entity,
      entityId: job.entityId,
      field: job.field,
      existingPath: job.path,
      originalBytes: original.length,
      optimizedBytes: optimized.bytes,
      status: 'exception',
      exception: optimized.exception,
    }
    reportRows.push(row)
    checkpoint.done[key] = row
    return
  }

  await uploadOptimized(job.bucket, newPath, optimized.buffer, optimized.mime)
  if (!dryRun) await job.update(newPath)

  // Verify download
  let verification = 'skipped_dry_run'
  if (!dryRun) {
    try {
      const probe = await downloadStorage(job.bucket, newPath)
      verification =
        probe.length === optimized.bytes && probe.subarray(4, 8).toString('ascii') === 'ftyp'
          ? 'verified'
          : probe.length === optimized.bytes
            ? 'verified_size'
            : 'size_mismatch'
    } catch (e) {
      verification = `verify_failed:${e.message}`
    }
  }

  const row = {
    entity: job.entity,
    entityId: job.entityId,
    field: job.field,
    existingPath: job.path,
    newPath,
    contentHash: hash,
    originalFormat: optimized.originalFormat,
    originalBytes: original.length,
    optimizedFormat: optimized.format,
    optimizedBytes: optimized.bytes,
    width: optimized.width,
    height: optimized.height,
    compressionPct: Number(
      (((original.length - optimized.bytes) / original.length) * 100).toFixed(1),
    ),
    status: 'migrated',
    verification,
    exception: optimized.exception,
  }
  checkpoint.hashReuse[hash] = newPath
  checkpoint.done[key] = row
  rollback.push({ ...row, restorePath: job.path, bucket: job.bucket })
  reportRows.push(row)
}

async function persist() {
  await fs.writeFile(checkpointPath, JSON.stringify(checkpoint, null, 2))
  await fs.writeFile(rollbackPath, JSON.stringify(rollback, null, 2))
  const originalTotal = reportRows.reduce((s, r) => s + (r.originalBytes || 0), 0)
  const optimizedTotal = reportRows.reduce(
    (s, r) => s + (r.optimizedBytes || r.originalBytes || 0),
    0,
  )
  const summary = {
    dryRun,
    generatedAt: new Date().toISOString(),
    totalDiscovered: reportRows.length,
    totalMigrated: reportRows.filter((r) => r.status === 'migrated').length,
    totalAlreadyCompliant: reportRows.filter((r) => r.status === 'already_compliant').length,
    totalReused: reportRows.filter((r) => r.status === 'reused_duplicate').length,
    totalExceptions: reportRows.filter((r) => r.status === 'exception').length,
    totalOriginalBytes: originalTotal,
    totalOptimizedBytes: optimizedTotal,
    savingsBytes: originalTotal - optimizedTotal,
    savingsPct: originalTotal
      ? Number((((originalTotal - optimizedTotal) / originalTotal) * 100).toFixed(1))
      : 0,
    rows: reportRows,
  }
  await fs.writeFile(reportPath, JSON.stringify(summary, null, 2))
  return summary
}

/** @type {Array<Parameters<typeof migrateOne>[0]>} */
const jobs = []

if (!productsOnly) {
  const { data: heroes, error: hErr } = await supabase
    .from('website_hero_slides')
    .select('id,desktop_image_path,tablet_image_path,mobile_image_path')
  if (hErr) throw hErr
  for (const row of heroes ?? []) {
    for (const [field, kind] of [
      ['desktop_image_path', 'hero-desktop'],
      ['tablet_image_path', 'hero-tablet'],
      ['mobile_image_path', 'hero-mobile'],
    ]) {
      const p = row[field]
      if (!p) continue
      jobs.push({
        entity: 'website_hero_slides',
        entityId: row.id,
        field,
        bucket: 'website-media',
        path: p,
        kind,
        update: async (newPath) => {
          const { error } = await supabase
            .from('website_hero_slides')
            .update({ [field]: newPath })
            .eq('id', row.id)
          if (error) throw error
        },
      })
    }
  }

  const { data: sideSettings } = await supabase
    .from('website_hero_side_settings')
    .select('id,promos')
  for (const settings of sideSettings ?? []) {
    const promos = Array.isArray(settings.promos) ? settings.promos : []
    for (const promo of promos) {
      for (const [field, kind] of [
        ['imagePath', 'hero-side-desktop'],
        ['mobileImagePath', 'hero-side-mobile'],
      ]) {
        const p = promo[field] || promo[field === 'imagePath' ? 'image_path' : 'mobile_image_path']
        if (!p || typeof p !== 'string') continue
        jobs.push({
          entity: 'website_hero_side_settings.promos',
          entityId: `${settings.id}:${promo.id || p}`,
          field,
          bucket: 'website-media',
          path: p,
          kind,
          update: async (newPath) => {
            const { data: fresh, error: rErr } = await supabase
              .from('website_hero_side_settings')
              .select('promos')
              .eq('id', settings.id)
              .single()
            if (rErr) throw rErr
            const next = (fresh.promos ?? []).map((item) => {
              const match =
                (promo.id && item.id === promo.id) ||
                item.imagePath === p ||
                item.mobileImagePath === p ||
                item.image_path === p ||
                item.mobile_image_path === p
              if (!match) return item
              return { ...item, [field]: newPath }
            })
            const { error } = await supabase
              .from('website_hero_side_settings')
              .update({ promos: next })
              .eq('id', settings.id)
            if (error) throw error
          },
        })
      }
    }
  }

  const { data: homepage } = await supabase
    .from('website_homepage_settings')
    .select('id,promo_banners,shop_by_styles,beauty_guides')
    .limit(20)

  for (const settings of homepage ?? []) {
    const banners = Array.isArray(settings.promo_banners) ? settings.promo_banners : []
    for (const b of banners) {
      for (const [field, pathKey] of [
        ['desktopPath', 'promo-desktop'],
        ['mobilePath', 'promo-mobile'],
      ]) {
        const p = b[field] || b[field === 'desktopPath' ? 'desktop_path' : 'mobile_path']
        if (!p || typeof p !== 'string') continue
        jobs.push({
          entity: 'website_homepage_settings.promo_banners',
          entityId: `${settings.id}:${b.id || p}`,
          field,
          bucket: 'website-media',
          path: p,
          kind: pathKey,
          update: async (newPath) => {
            const { data: fresh, error: rErr } = await supabase
              .from('website_homepage_settings')
              .select('promo_banners')
              .eq('id', settings.id)
              .single()
            if (rErr) throw rErr
            const next = (fresh.promo_banners ?? []).map((item) => {
              if ((item.id && item.id === b.id) || item.desktopPath === p || item.mobilePath === p) {
                return { ...item, [field]: newPath }
              }
              return item
            })
            const { error } = await supabase
              .from('website_homepage_settings')
              .update({ promo_banners: next })
              .eq('id', settings.id)
            if (error) throw error
          },
        })
      }
    }

    for (const style of settings.shop_by_styles ?? []) {
      const p = style.imagePath || style.image_path
      if (!p) continue
      jobs.push({
        entity: 'website_homepage_settings.shop_by_styles',
        entityId: `${settings.id}:${style.id || p}`,
        field: 'imagePath',
        bucket: 'website-media',
        path: p,
        kind: 'collection',
        update: async (newPath) => {
          const { data: fresh, error: rErr } = await supabase
            .from('website_homepage_settings')
            .select('shop_by_styles')
            .eq('id', settings.id)
            .single()
          if (rErr) throw rErr
          const next = (fresh.shop_by_styles ?? []).map((item) =>
            item.id === style.id || item.imagePath === p || item.image_path === p
              ? { ...item, imagePath: newPath, image_path: newPath }
              : item,
          )
          const { error } = await supabase
            .from('website_homepage_settings')
            .update({ shop_by_styles: next })
            .eq('id', settings.id)
          if (error) throw error
        },
      })
    }

    for (const guide of settings.beauty_guides ?? []) {
      const p = guide.imagePath || guide.image_path
      if (!p) continue
      jobs.push({
        entity: 'website_homepage_settings.beauty_guides',
        entityId: `${settings.id}:${guide.id || p}`,
        field: 'imagePath',
        bucket: 'website-media',
        path: p,
        kind: 'collection',
        update: async (newPath) => {
          const { data: fresh, error: rErr } = await supabase
            .from('website_homepage_settings')
            .select('beauty_guides')
            .eq('id', settings.id)
            .single()
          if (rErr) throw rErr
          const next = (fresh.beauty_guides ?? []).map((item) =>
            item.id === guide.id || item.imagePath === p || item.image_path === p
              ? { ...item, imagePath: newPath, image_path: newPath }
              : item,
          )
          const { error } = await supabase
            .from('website_homepage_settings')
            .update({ beauty_guides: next })
            .eq('id', settings.id)
          if (error) throw error
        },
      })
    }
  }

  // Category covers (may be storage paths or URLs)
  const { data: cats } = await supabase
    .from('categories')
    .select('id,image_url')
    .not('image_url', 'is', null)
  for (const cat of cats ?? []) {
    const p = cat.image_url
    if (!p || p.startsWith('http') || p.startsWith('/')) continue
    const bucket = p.includes('hero') || p.includes('promo') ? 'website-media' : 'product-images'
    jobs.push({
      entity: 'categories',
      entityId: cat.id,
      field: 'image_url',
      bucket,
      path: p,
      kind: 'category',
      update: async (newPath) => {
        const { error } = await supabase
          .from('categories')
          .update({ image_url: newPath })
          .eq('id', cat.id)
        if (error) throw error
      },
    })
  }
}

if (!skipProducts) {
  // Cover images for active products — paginate
  let from = 0
  const pageSize = 500
  for (;;) {
    const { data: imgs, error } = await supabase
      .from('product_images')
      .select('id,product_id,storage_path,is_cover')
      .is('deleted_at', null)
      .not('storage_path', 'is', null)
      .range(from, from + pageSize - 1)
    if (error) throw error
    if (!imgs?.length) break
    for (const img of imgs) {
      if (!img.storage_path) continue
      jobs.push({
        entity: 'product_images',
        entityId: img.id,
        field: 'storage_path',
        bucket: 'product-images',
        path: img.storage_path,
        kind: 'product',
        update: async (newPath) => {
          const { error: uErr } = await supabase
            .from('product_images')
            .update({ storage_path: newPath })
            .eq('id', img.id)
          if (uErr) throw uErr
        },
      })
    }
    if (imgs.length < pageSize) break
    from += pageSize
  }
}

const capped = jobs.slice(0, Number.isFinite(limit) ? limit : jobs.length)
console.log(`Jobs: ${jobs.length} (running ${capped.length})${dryRun ? ' [dry-run]' : ''}`)

const concurrency = Math.max(1, Number(flags.concurrency ?? 4))
let i = 0
async function runPool() {
  let cursor = 0
  async function worker() {
    for (;;) {
      const idx = cursor++
      if (idx >= capped.length) return
      const job = capped[idx]
      i++
      const n = i
      try {
        await migrateOne(job)
        console.log(`[${n}/${capped.length}] ${job.entity} ${job.field} ${job.path}`)
      } catch (e) {
        console.error(`[${n}/${capped.length}] FAIL ${job.path}:`, e.message || e)
        reportRows.push({
          entity: job.entity,
          entityId: job.entityId,
          field: job.field,
          existingPath: job.path,
          status: 'failed',
          exception: String(e.message || e),
        })
      }
      if (n % 20 === 0) await persist()
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()))
}
await runPool()

const summary = await persist()
console.log(
  JSON.stringify(
    {
      totalDiscovered: summary.totalDiscovered,
      totalMigrated: summary.totalMigrated,
      totalAlreadyCompliant: summary.totalAlreadyCompliant,
      totalExceptions: summary.totalExceptions,
      totalOriginalBytes: summary.totalOriginalBytes,
      totalOptimizedBytes: summary.totalOptimizedBytes,
      savingsPct: summary.savingsPct,
      reportPath,
    },
    null,
    2,
  ),
)
