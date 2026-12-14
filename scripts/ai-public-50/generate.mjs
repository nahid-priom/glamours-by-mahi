#!/usr/bin/env node
/**
 * Generate AI images for the Public-50 selection via Edge ai-generate-product-image.
 * Default: dry-run. Pass --live to spend.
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

const SUCCESS_STATUSES = new Set(['ready', 'approved', 'published'])

function idempotencyKey(product, model, promptVersion = 1) {
  return `public50:${product.product_id}:${product.source_hash}:${promptVersion}:${model}`
}

async function mapWithConcurrency(items, limit, fn) {
  const results = new Array(items.length)
  let next = 0
  async function worker() {
    while (next < items.length) {
      const i = next++
      results[i] = await fn(items[i], i)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()))
  return results
}

function limitArg() {
  const raw = process.argv.find((a) => a.startsWith('--limit='))
  if (!raw) return null
  const n = Number.parseInt(raw.split('=')[1], 10)
  return Number.isFinite(n) && n > 0 ? n : null
}

async function main() {
  const live = hasFlag('--live')
  const limit = limitArg()
  const selected = readJson('selected-products.json')
  if (!selected?.products?.length) throw new Error('Run ai:public50:select first')
  if (limit) selected.products = selected.products.slice(0, limit)

  const pool = createPool()
  let model = 'gemini-2.5-flash-image'
  let concurrency = 3
  try {
    const { rows } = await pool.query(
      `SELECT image_model, max_concurrent FROM ai_settings WHERE organization_id = $1`,
      [organizationId],
    )
    if (rows[0]?.image_model) model = rows[0].image_model
    if (rows[0]?.max_concurrent) concurrency = Math.max(1, Number(rows[0].max_concurrent) || 3)
  } catch {
    /* settings optional before migration */
  }

  const verify = readJson('gemini-verify.json')
  if (verify?.selectedModel) model = verify.selectedModel

  const dryResults = []
  for (const p of selected.products) {
    const key = idempotencyKey(p, model)
    const { rows: existing } = await pool.query(
      `SELECT id, status, generated_storage_path, idempotency_key
       FROM ai_generation_jobs
       WHERE organization_id = $1 AND idempotency_key = $2
       LIMIT 1`,
      [organizationId, key],
    )
    dryResults.push({
      product_id: p.product_id,
      base_sku: p.base_sku,
      name: p.name,
      category_id: p.category_id,
      source_storage_path: p.storage_path,
      source_hash: p.source_hash,
      idempotency_key: key,
      model,
      existing_job_id: existing[0]?.id || null,
      existing_status: existing[0]?.status || null,
      action: existing[0] && SUCCESS_STATUSES.has(existing[0].status) ? 'skip_success' : 'generate',
    })
  }

  if (!live) {
    writeCsv('generation-results.csv', dryResults, [
      'product_id',
      'base_sku',
      'name',
      'category_id',
      'source_storage_path',
      'source_hash',
      'idempotency_key',
      'model',
      'existing_job_id',
      'existing_status',
      'action',
    ])
    writeJson('generation-dry-run.json', {
      mode: 'dry-run',
      model,
      concurrency,
      toGenerate: dryResults.filter((r) => r.action === 'generate').length,
      toSkip: dryResults.filter((r) => r.action === 'skip_success').length,
      rows: dryResults,
    })
    console.log(
      JSON.stringify(
        {
          ok: true,
          mode: 'dry-run',
          model,
          toGenerate: dryResults.filter((r) => r.action === 'generate').length,
          toSkip: dryResults.filter((r) => r.action === 'skip_success').length,
          hint: 'Re-run with --live to invoke Edge generation',
        },
        null,
        2,
      ),
    )
    await pool.end()
    return
  }

  const supabase = createAuthedSupabase()
  await signInAdmin(supabase)

  const results = await mapWithConcurrency(dryResults, concurrency, async (row) => {
    if (row.action === 'skip_success') {
      return { ...row, status: row.existing_status, job_id: row.existing_job_id, skipped: true }
    }
    try {
      const { data, error } = await supabase.functions.invoke('ai-generate-product-image', {
        body: {
          product_id: row.product_id,
          source_storage_path: row.source_storage_path,
          source_bucket: 'product-images',
          category_id: row.category_id,
          idempotency_key: row.idempotency_key,
          force_regenerate: false,
        },
      })
      if (error) {
        const detail =
          (data && typeof data === 'object' && (data.error || data.message)) ||
          error.context?.body ||
          error.message ||
          String(error)
        return {
          ...row,
          status: 'failed',
          error: typeof detail === 'string' ? detail : JSON.stringify(detail),
          response: data ?? null,
          skipped: false,
        }
      }
      if (data?.error) {
        return {
          ...row,
          status: 'failed',
          error: String(data.error),
          response: data,
          skipped: false,
        }
      }
      const job = data?.job || data
      return {
        ...row,
        status: job?.status || data?.status || 'unknown',
        job_id: job?.id || data?.job_id || null,
        generated_storage_path: job?.generated_storage_path || null,
        error: null,
        skipped: false,
      }
    } catch (err) {
      return { ...row, status: 'failed', error: String(err.message || err), skipped: false }
    }
  })

  writeCsv(
    'generation-results.csv',
    results.map((r) => ({
      product_id: r.product_id,
      base_sku: r.base_sku,
      name: r.name,
      category_id: r.category_id,
      idempotency_key: r.idempotency_key,
      model: r.model,
      job_id: r.job_id || r.existing_job_id,
      status: r.status || r.existing_status,
      skipped: Boolean(r.skipped),
      generated_storage_path: r.generated_storage_path || '',
      error: r.error || '',
    })),
    [
      'product_id',
      'base_sku',
      'name',
      'category_id',
      'idempotency_key',
      'model',
      'job_id',
      'status',
      'skipped',
      'generated_storage_path',
      'error',
    ],
  )
  writeJson('generation-live.json', {
    mode: 'live',
    model,
    concurrency,
    success: results.filter((r) => SUCCESS_STATUSES.has(r.status) || r.skipped).length,
    failed: results.filter((r) => r.status === 'failed').length,
    results,
  })

  console.log(
    JSON.stringify(
      {
        ok: true,
        mode: 'live',
        success: results.filter((r) => SUCCESS_STATUSES.has(r.status) || r.skipped).length,
        failed: results.filter((r) => r.status === 'failed').length,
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
