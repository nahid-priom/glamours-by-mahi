#!/usr/bin/env node
/**
 * Approve + publish Public-50 AI jobs with AVIF derivatives.
 * Default dry-run. --live writes. --approve-ready marks ready jobs approved first.
 */
import {
  createAuthedSupabase,
  createPool,
  hasFlag,
  organizationId,
  readJson,
  signInAdmin,
  writeCsv,
  writeJson,
} from './lib/env.mjs'
import { buildAvifDerivatives } from './lib/avif.mjs'

const BUCKET = 'product-images'
const AI_BUCKET = 'ai-generated-images'

async function downloadStorage(supabase, bucket, path) {
  const { data, error } = await supabase.storage.from(bucket).download(path)
  if (error) throw error
  const buf = Buffer.from(await data.arrayBuffer())
  return buf
}

async function publishOne(supabase, pool, job, product, live) {
  const prior = await pool.query(
    `SELECT id, storage_path FROM product_images
     WHERE product_id = $1 AND deleted_at IS NULL AND variant_id IS NULL AND is_cover = true
     LIMIT 1`,
    [product.product_id],
  )
  const priorCover = prior.rows[0] || null

  if (!live) {
    return {
      product_id: product.product_id,
      job_id: job.id,
      status: job.status,
      action: 'would_publish',
      prior_cover_id: priorCover?.id || null,
    }
  }

  if (job.status === 'ready' && hasFlag('--approve-ready')) {
    await pool.query(
      `UPDATE ai_generation_jobs
       SET status = 'approved', approved_at = timezone('utc', now()), updated_at = timezone('utc', now())
       WHERE id = $1`,
      [job.id],
    )
    job.status = 'approved'
  }

  if (!['approved', 'ready'].includes(job.status) && job.status !== 'published') {
    return {
      product_id: product.product_id,
      job_id: job.id,
      status: job.status,
      action: 'skipped_not_approvable',
      prior_cover_id: priorCover?.id || null,
    }
  }

  if (job.status === 'published' && job.published_product_image_id) {
    return {
      product_id: product.product_id,
      job_id: job.id,
      status: 'published',
      action: 'already_published',
      published_product_image_id: job.published_product_image_id,
      prior_cover_id: priorCover?.id || null,
    }
  }

  if (!job.generated_storage_path) {
    return {
      product_id: product.product_id,
      job_id: job.id,
      status: job.status,
      action: 'failed',
      error: 'missing generated_storage_path',
    }
  }

  const master = await downloadStorage(supabase, AI_BUCKET, job.generated_storage_path)
  const { derivatives } = await buildAvifDerivatives(master)

  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const base = `${organizationId}/products/${product.product_id}/ai-public50/${stamp}`
  const paths = {
    thumb: `${base}-thumb.avif`,
    card: `${base}-card.avif`,
    detail: `${base}-detail.avif`,
  }

  for (const key of ['thumb', 'card', 'detail']) {
    const { error } = await supabase.storage.from(BUCKET).upload(paths[key], derivatives[key].buffer, {
      contentType: 'image/avif',
      upsert: false,
      cacheControl: '31536000',
    })
    if (error) throw error
  }

  // Soft-clear previous covers (keep originals via soft delete, not storage delete)
  await pool.query(
    `UPDATE product_images
     SET is_cover = false, updated_at = timezone('utc', now())
     WHERE product_id = $1 AND deleted_at IS NULL AND variant_id IS NULL AND is_cover = true`,
    [product.product_id],
  )

  const metadata = {
    source: 'ai_public50',
    ai_job_id: job.id,
    model: job.model_id,
    prompt_version: job.prompt_version,
    prior_cover_id: priorCover?.id || null,
    prior_cover_path: priorCover?.storage_path || null,
    master_path: job.generated_storage_path,
    derivatives: paths,
    derivative_bytes: {
      thumb: derivatives.thumb.bytes,
      card: derivatives.card.bytes,
      detail: derivatives.detail.bytes,
    },
  }

  const inserted = await pool.query(
    `INSERT INTO product_images (
       organization_id, product_id, variant_id, storage_path, is_cover, sort_order, metadata
     ) VALUES ($1, $2, NULL, $3, true, 0, $4::jsonb)
     RETURNING id, storage_path`,
    [organizationId, product.product_id, paths.card, JSON.stringify(metadata)],
  )

  const imageId = inserted.rows[0].id
  const usage = {
    ...(job.usage_metadata || {}),
    public50_publish: {
      prior_cover_id: priorCover?.id || null,
      prior_cover_path: priorCover?.storage_path || null,
      published_image_id: imageId,
      derivatives: paths,
      published_at: new Date().toISOString(),
    },
  }

  await pool.query(
    `UPDATE ai_generation_jobs
     SET status = 'published',
         published_product_image_id = $2,
         published_at = timezone('utc', now()),
         usage_metadata = $3::jsonb,
         updated_at = timezone('utc', now())
     WHERE id = $1`,
    [job.id, imageId, JSON.stringify(usage)],
  )

  return {
    product_id: product.product_id,
    job_id: job.id,
    status: 'published',
    action: 'published',
    published_product_image_id: imageId,
    cover_path: paths.card,
    derivatives: paths,
    prior_cover_id: priorCover?.id || null,
    derivative_bytes: metadata.derivative_bytes,
  }
}

async function main() {
  const live = hasFlag('--live')
  const selected = readJson('selected-products.json')
  if (!selected?.products?.length) throw new Error('Run select first')

  const pool = createPool()
  const productIds = selected.products.map((p) => p.product_id)
  const { rows: jobs } = await pool.query(
    `SELECT DISTINCT ON (product_id)
       id, product_id, status, generated_storage_path, model_id, prompt_version,
       published_product_image_id, usage_metadata, idempotency_key
     FROM ai_generation_jobs
     WHERE organization_id = $1
       AND product_id = ANY($2::uuid[])
       AND idempotency_key LIKE 'public50:%'
     ORDER BY product_id, created_at DESC`,
    [organizationId, productIds],
  )
  const jobByProduct = new Map(jobs.map((j) => [j.product_id, j]))
  const byId = new Map(selected.products.map((p) => [p.product_id, p]))

  let supabase = null
  if (live) {
    supabase = createAuthedSupabase()
    await signInAdmin(supabase)
  }

  const results = []
  for (const productId of productIds) {
    const product = byId.get(productId)
    const job = jobByProduct.get(productId)
    if (!job) {
      results.push({
        product_id: productId,
        action: 'missing_job',
        status: 'missing',
        error: 'no public50 job',
      })
      continue
    }
    try {
      const row = await publishOne(supabase, pool, job, product, live)
      results.push(row)
    } catch (err) {
      results.push({
        product_id: productId,
        job_id: job.id,
        action: 'failed',
        status: 'failed',
        error: String(err.message || err),
      })
    }
  }

  writeCsv(
    'publish-results.csv',
    results.map((r) => ({
      product_id: r.product_id,
      job_id: r.job_id || '',
      status: r.status || '',
      action: r.action || '',
      published_product_image_id: r.published_product_image_id || '',
      cover_path: r.cover_path || '',
      prior_cover_id: r.prior_cover_id || '',
      thumb_bytes: r.derivative_bytes?.thumb || '',
      card_bytes: r.derivative_bytes?.card || '',
      detail_bytes: r.derivative_bytes?.detail || '',
      error: r.error || '',
    })),
    [
      'product_id',
      'job_id',
      'status',
      'action',
      'published_product_image_id',
      'cover_path',
      'prior_cover_id',
      'thumb_bytes',
      'card_bytes',
      'detail_bytes',
      'error',
    ],
  )
  writeJson('publish-results.json', {
    mode: live ? 'live' : 'dry-run',
    published: results.filter((r) => r.action === 'published' || r.action === 'already_published')
      .length,
    results,
  })

  console.log(
    JSON.stringify(
      {
        ok: true,
        mode: live ? 'live' : 'dry-run',
        published: results.filter(
          (r) => r.action === 'published' || r.action === 'already_published',
        ).length,
        failed: results.filter((r) => r.action === 'failed' || r.action === 'missing_job').length,
      },
      null,
      2,
    ),
  )
  await pool.end()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
