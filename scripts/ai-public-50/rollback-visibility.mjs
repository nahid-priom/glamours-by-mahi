#!/usr/bin/env node
/**
 * Restore is_public_visible from visibility-baseline.json
 */
import { createPool, hasFlag, organizationId, readJson, writeJson } from './lib/env.mjs'

async function main() {
  const apply = hasFlag('--apply')
  const baseline = readJson('visibility-baseline.json')
  if (!baseline?.products?.length) {
    throw new Error('Missing reports/public-50/visibility-baseline.json — run select first')
  }

  const pool = createPool()
  try {
    if (!apply) {
      const preview = {
        mode: 'dry-run',
        wouldRestore: baseline.products.length,
        visibleTrue: baseline.products.filter((p) => p.is_public_visible).length,
        visibleFalse: baseline.products.filter((p) => !p.is_public_visible).length,
      }
      writeJson('visibility-rollback.json', preview)
      console.log(JSON.stringify(preview, null, 2))
      return
    }

    await pool.query('BEGIN')
    // Fast path: set all true then flip false where baseline was false
    await pool.query(
      `UPDATE products
       SET is_public_visible = true, updated_at = timezone('utc', now())
       WHERE organization_id = $1 AND deleted_at IS NULL`,
      [organizationId],
    )
    const hiddenIds = baseline.products.filter((p) => !p.is_public_visible).map((p) => p.id)
    if (hiddenIds.length) {
      // chunk updates
      const chunk = 500
      for (let i = 0; i < hiddenIds.length; i += chunk) {
        const slice = hiddenIds.slice(i, i + chunk)
        await pool.query(
          `UPDATE products
           SET is_public_visible = false, updated_at = timezone('utc', now())
           WHERE organization_id = $1 AND id = ANY($2::uuid[])`,
          [organizationId, slice],
        )
      }
    }
    await pool.query('COMMIT')

    const result = {
      mode: 'applied',
      restoredAt: new Date().toISOString(),
      restored: baseline.products.length,
      hiddenRestored: hiddenIds.length,
    }
    writeJson('visibility-rollback.json', result)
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
