import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { Pool } from 'pg'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const bucket = 'product-images'
const concurrency = Math.max(1, Number.parseInt(process.env.IMAGE_IMPORT_CONCURRENCY ?? '8', 10) || 8)

function readEnvFile(filename) {
  const file = path.join(root, filename)
  if (!fs.existsSync(file)) return {}
  return Object.fromEntries(
    fs
      .readFileSync(file, 'utf8')
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#') && line.includes('='))
      .map((line) => {
        const index = line.indexOf('=')
        const key = line.slice(0, index).trim()
        const value = line.slice(index + 1).trim().replace(/^("|')|("|')$/g, '')
        return [key, value]
      }),
  )
}

const env = { ...readEnvFile('.env.local'), ...readEnvFile('.env.e2e.local'), ...process.env }
const organizationId = env.MIGRATION_ORG_ID?.trim() || 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'

function required(name) {
  const value = env[name]?.trim()
  if (!value) throw new Error(`Missing ${name}`)
  return value
}

function extensionFor(contentType, sourceUrl) {
  const byType = {
    'image/avif': 'avif',
    'image/gif': 'gif',
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  }
  const normalizedType = contentType.split(';', 1)[0].toLowerCase()
  if (byType[normalizedType]) return byType[normalizedType]
  const match = new URL(sourceUrl).pathname.match(/\.([a-zA-Z0-9]{2,5})$/)
  return match?.[1]?.toLowerCase() ?? 'webp'
}

async function downloadImage(url) {
  let lastError
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(45_000) })
      if (!response.ok) throw new Error(`source returned HTTP ${response.status}`)
      const contentType = response.headers.get('content-type') ?? 'application/octet-stream'
      if (!contentType.toLowerCase().startsWith('image/')) {
        throw new Error(`source returned ${contentType}, not an image`)
      }
      const data = await response.arrayBuffer()
      if (data.byteLength === 0) throw new Error('source returned an empty image')
      if (data.byteLength > 15 * 1024 * 1024) throw new Error('image exceeds 15 MB')
      return { data, contentType }
    } catch (error) {
      lastError = error
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 500))
    }
  }
  throw lastError
}

async function main() {
  const database = new Pool({
    connectionString: required('DATABASE_URL'),
    ssl: { rejectUnauthorized: false },
    max: concurrency,
  })
  const supabase = createClient(
    required('VITE_SUPABASE_URL'),
    env.VITE_SUPABASE_ANON_KEY?.trim() || required('VITE_SUPABASE_PUBLISHABLE_KEY'),
    { auth: { persistSession: false, autoRefreshToken: false } },
  )

  const { error: authError } = await supabase.auth.signInWithPassword({
    email: required('E2E_ADMIN_EMAIL'),
    password: required('E2E_ADMIN_PASSWORD'),
  })
  if (authError) throw authError

  try {
    const { rows } = await database.query(
      `
        SELECT DISTINCT ON (p.id)
          p.id AS product_id,
          pv.id AS variant_id,
          pv.image_path AS source_url
        FROM public.products p
        JOIN public.product_variants pv
          ON pv.product_id = p.id
         AND pv.deleted_at IS NULL
        LEFT JOIN public.product_images pi
          ON pi.product_id = p.id
         AND pi.variant_id IS NULL
         AND pi.is_cover = true
         AND pi.deleted_at IS NULL
        WHERE p.organization_id = $1
          AND p.deleted_at IS NULL
          AND pi.id IS NULL
          AND pv.image_path LIKE 'http%'
          AND pv.image_path NOT LIKE '%/images/nopic.png%'
        ORDER BY p.id, pv.created_at, pv.id
      `,
      [organizationId],
    )

    console.log(`Found ${rows.length} Amar product images to import with ${concurrency} workers.`)
    let cursor = 0
    let imported = 0
    const failures = []

    async function worker() {
      while (true) {
        const index = cursor
        cursor += 1
        if (index >= rows.length) return
        const row = rows[index]
        try {
          const image = await downloadImage(row.source_url)
          const extension = extensionFor(image.contentType, row.source_url)
          const storagePath = `${organizationId}/${row.product_id}/amar-cover.${extension}`
          const { error: uploadError } = await supabase.storage.from(bucket).upload(
            storagePath,
            image.data,
            {
              contentType: image.contentType,
              cacheControl: '31536000',
              upsert: true,
            },
          )
          if (uploadError) throw uploadError

          await database.query(
            `
              WITH saved_cover AS (
                INSERT INTO public.product_images (
                  organization_id, product_id, storage_path, is_cover, sort_order, metadata
                )
                VALUES ($1, $2, $3, true, 0, $4::jsonb)
                ON CONFLICT (product_id)
                  WHERE deleted_at IS NULL AND is_cover = true AND variant_id IS NULL
                DO UPDATE SET
                  storage_path = EXCLUDED.storage_path,
                  metadata = EXCLUDED.metadata,
                  updated_at = timezone('utc', now())
                RETURNING product_id
              )
              UPDATE public.product_variants
              SET image_path = $3
              WHERE id = $5
                AND EXISTS (SELECT 1 FROM saved_cover)
            `,
            [
              organizationId,
              row.product_id,
              storagePath,
              JSON.stringify({ source: 'amar_solution', source_url: row.source_url }),
              row.variant_id,
            ],
          )
          imported += 1
          if (imported % 100 === 0 || imported === rows.length) {
            console.log(`Imported ${imported}/${rows.length} images.`)
          }
        } catch (error) {
          failures.push({
            product_id: row.product_id,
            source_url: row.source_url,
            error: error instanceof Error ? error.message : String(error),
          })
          console.error(`Failed ${row.product_id}: ${failures.at(-1).error}`)
        }
      }
    }

    await Promise.all(Array.from({ length: concurrency }, () => worker()))

    if (rows.length > 0) {
      const report = {
        attempted: rows.length,
        imported,
        failed: failures.length,
        failures,
        completed_at: new Date().toISOString(),
      }
      const reportPath = path.join(root, 'migration/amar-solution/product-image-import-report.json')
      fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`)
    }
    console.log(JSON.stringify({ attempted: rows.length, imported, failed: failures.length }, null, 2))
    if (failures.length > 0) process.exitCode = 1
  } finally {
    await database.end()
    await supabase.auth.signOut()
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
})
