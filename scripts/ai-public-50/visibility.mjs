#!/usr/bin/env node
/**
 * Apply Public-50 storefront visibility cutover.
 * Default dry-run. --apply writes. Gate: >=45 published unless --force.
 */
import {
  createPool,
  hasFlag,
  organizationId,
  readJson,
  writeJson,
} from './lib/env.mjs'

async function main() {
  const apply = hasFlag('--apply')
  const force = hasFlag('--force')
  const selected = readJson('selected-products.json')
  if (!selected?.products?.length) throw new Error('Run select first')

  const publish = readJson('publish-results.json')
  const publishedCount =
    publish?.results?.filter(
      (r) => r.action === 'published' || r.action === 'already_published',
    ).length ?? 0

  if (!force && publishedCount < 45) {
    const msg = {
      ok: false,
      blocker: `Publish gate failed: ${publishedCount}/50 published (need >=45 or --force)`,
      publishedCount,
    }
    writeJson('visibility-results.json', msg)
    console.log(JSON.stringify(msg, null, 2))
    process.exitCode = 2
    return
  }

  const ids = selected.products.map((p) => p.product_id)
  const pool = createPool()
  try {
    await pool.query(
      `ALTER TABLE products ADD COLUMN IF NOT EXISTS is_public_visible boolean NOT NULL DEFAULT true`,
    ).catch(() => {})

    const { rows: before } = await pool.query(
      `SELECT
         count(*) FILTER (WHERE is_public_visible)::int AS visible,
         count(*)::int AS total
       FROM products
       WHERE organization_id = $1 AND deleted_at IS NULL`,
      [organizationId],
    )

    if (!apply) {
      const preview = {
        mode: 'dry-run',
        wouldSetVisible: ids.length,
        wouldHide: Number(before[0].total) - ids.length,
        publishedCount,
        currentVisible: before[0].visible,
      }
      writeJson('visibility-results.json', preview)
      console.log(JSON.stringify(preview, null, 2))
      return
    }

    await pool.query('BEGIN')
    await pool.query(
      `UPDATE products
       SET is_public_visible = false, updated_at = timezone('utc', now())
       WHERE organization_id = $1 AND deleted_at IS NULL`,
      [organizationId],
    )
    await pool.query(
      `UPDATE products
       SET is_public_visible = true, updated_at = timezone('utc', now())
       WHERE organization_id = $1 AND id = ANY($2::uuid[])`,
      [organizationId, ids],
    )
    await pool.query('COMMIT')

    const { rows: after } = await pool.query(
      `SELECT
         count(*) FILTER (WHERE is_public_visible)::int AS visible,
         count(*) FILTER (WHERE NOT is_public_visible)::int AS hidden,
         count(*)::int AS total
       FROM products
       WHERE organization_id = $1 AND deleted_at IS NULL`,
      [organizationId],
    )

    const result = {
      mode: 'applied',
      appliedAt: new Date().toISOString(),
      selectedVisible: ids.length,
      publishedCount,
      before: before[0],
      after: after[0],
    }
    writeJson('visibility-results.json', result)
    console.log(JSON.stringify(result, null, 2))
  } catch (err) {
    await pool.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    await pool.end()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
