#!/usr/bin/env node
/**
 * Seed ai_category_prompts for categories represented in the Public-50 selection.
 */
import {
  CATEGORY_PROMPTS,
  createPool,
  organizationId,
  readJson,
  strategyForCategory,
  writeJson,
} from './lib/env.mjs'

async function main() {
  const selected = readJson('selected-products.json')
  if (!selected?.products?.length) {
    throw new Error('Run npm run ai:public50:select first')
  }

  const byCategory = new Map()
  for (const p of selected.products) {
    if (!p.category_id) continue
    if (!byCategory.has(p.category_id)) {
      byCategory.set(p.category_id, {
        category_id: p.category_id,
        category_name: p.category_name,
        category_bucket: p.category_bucket,
      })
    }
  }

  const pool = createPool()
  const results = []
  try {
    for (const cat of byCategory.values()) {
      const strategy = strategyForCategory(cat.category_bucket)
      const tpl = CATEGORY_PROMPTS[strategy]
      const { rows } = await pool.query(
        `
        INSERT INTO ai_category_prompts (
          organization_id, category_id, strategy, prompt, aspect_ratio,
          version, is_published, is_active
        )
        VALUES ($1, $2, $3, $4, $5, 1, true, true)
        ON CONFLICT (organization_id, category_id) DO UPDATE
          SET strategy = EXCLUDED.strategy,
              prompt = EXCLUDED.prompt,
              aspect_ratio = EXCLUDED.aspect_ratio,
              is_published = true,
              is_active = true,
              version = ai_category_prompts.version + 1,
              updated_at = timezone('utc', now())
        RETURNING id, category_id, strategy, version
        `,
        [organizationId, cat.category_id, strategy, tpl.prompt, tpl.aspect],
      )
      results.push({ ...cat, ...rows[0] })
    }
  } finally {
    await pool.end()
  }

  writeJson('category-prompts-seed.json', {
    seededAt: new Date().toISOString(),
    count: results.length,
    prompts: results,
  })
  console.log(JSON.stringify({ ok: true, seeded: results.length }, null, 2))
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
