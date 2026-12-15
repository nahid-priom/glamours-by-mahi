#!/usr/bin/env node
/**
 * Rollback published Public-50 covers using prior_cover_id stored on jobs.
 * Default dry-run. --apply writes (soft-deletes AI cover, restores prior cover flag).
 */
import { createPool, hasFlag, organizationId, readJson, writeJson } from './lib/env.mjs'

async function main() {
  const apply = hasFlag('--apply')
  const selected = readJson('selected-products.json')
  if (!selected?.products?.length) throw new Error('Run select first')

  const pool = createPool()
  const ids = selected.products.map((p) => p.product_id)
  const { rows: jobs } = await pool.query(
    `SELECT id, product_id, status, published_product_image_id, usage_metadata
     FROM ai_generation_jobs
     WHERE organization_id = $1
       AND product_id = ANY($2::uuid[])
       AND idempotency_key LIKE 'public50:%'
       AND status = 'published'`,
    [organizationId, ids],
  )

  const plan = jobs.map((j) => {
    const meta = j.usage_metadata?.public50_publish || {}
    return {
      job_id: j.id,
      product_id: j.product_id,
      published_product_image_id: j.published_product_image_id,
      prior_cover_id: meta.prior_cover_id || null,
    }
  })

  if (!apply) {
    writeJson('image-rollback.json', { mode: 'dry-run', count: plan.length, plan })
    console.log(JSON.stringify({ ok: true, mode: 'dry-run', count: plan.length }, null, 2))
    await pool.end()
    return
  }

  await pool.query('BEGIN')
  try {
    for (const row of plan) {
      if (row.published_product_image_id) {
        await pool.query(
          `UPDATE product_images
           SET deleted_at = timezone('utc', now()), is_cover = false, updated_at = timezone('utc', now())
           WHERE id = $1`,
          [row.published_product_image_id],
        )
      }
      if (row.prior_cover_id) {
        await pool.query(
          `UPDATE product_images
           SET deleted_at = NULL, is_cover = true, updated_at = timezone('utc', now())
           WHERE id = $1`,
          [row.prior_cover_id],
        )
      }
      await pool.query(
        `UPDATE ai_generation_jobs
         SET status = 'approved',
             published_product_image_id = NULL,
             published_at = NULL,
             updated_at = timezone('utc', now())
         WHERE id = $1`,
        [row.job_id],
      )
    }
    await pool.query('COMMIT')
  } catch (err) {
    await pool.query('ROLLBACK')
    throw err
  }

  writeJson('image-rollback.json', {
    mode: 'applied',
    rolledBackAt: new Date().toISOString(),
    count: plan.length,
    plan,
  })
  console.log(JSON.stringify({ ok: true, mode: 'applied', count: plan.length }, null, 2))
  await pool.end()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
