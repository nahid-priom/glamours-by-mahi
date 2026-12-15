#!/usr/bin/env node
/**
 * End-to-end Public-50 verification + delivery report draft.
 */
import {
  createPool,
  organizationId,
  readJson,
  writeJson,
} from './lib/env.mjs'
import { captureIntegrityBaseline, compareIntegrity } from './lib/integrity.mjs'

async function main() {
  const selected = readJson('selected-products.json')
  const generation = readJson('generation-live.json') || readJson('generation-dry-run.json')
  const publish = readJson('publish-results.json')
  const visibility = readJson('visibility-results.json')
  const gemini = readJson('gemini-verify.json')
  const baseline = readJson('integrity-baseline.json')

  const pool = createPool()
  const after = await captureIntegrityBaseline(pool, organizationId)
  writeJson('integrity-after.json', after)

  const integrity = baseline
    ? compareIntegrity(baseline, after, { allowImageDelta: true })
    : { ok: false, issues: ['missing integrity-baseline.json'] }

  const { rows: visibleRows } = await pool.query(
    `SELECT count(*)::int AS visible
     FROM products
     WHERE organization_id = $1 AND deleted_at IS NULL AND is_public_visible = true`,
    [organizationId],
  )
  const { rows: hiddenRows } = await pool.query(
    `SELECT count(*)::int AS hidden
     FROM products
     WHERE organization_id = $1 AND deleted_at IS NULL AND is_public_visible = false`,
    [organizationId],
  )

  const selectedIds = selected?.products?.map((p) => p.product_id) || []
  const { rows: selectedVisible } = await pool.query(
    `SELECT count(*)::int AS n
     FROM products
     WHERE organization_id = $1 AND id = ANY($2::uuid[]) AND is_public_visible = true`,
    [organizationId, selectedIds],
  )

  const { rows: publishedJobs } = await pool.query(
    `SELECT count(*)::int AS n
     FROM ai_generation_jobs
     WHERE organization_id = $1
       AND product_id = ANY($2::uuid[])
       AND idempotency_key LIKE 'public50:%'
       AND status = 'published'`,
    [organizationId, selectedIds],
  )

  const blockers = []
  if (!selected?.products || selected.products.length !== 50) {
    blockers.push('selected products count != 50')
  }
  if (gemini?.rotationRequired || gemini?.exposure?.geminiKeyInEnvLocal) {
    blockers.push('Gemini key exposure in local env — rotate key')
  }
  // Key may already be stripped from .env.local after an earlier exposure.
  if (gemini?.exposure?.note?.includes('rotate')) {
    blockers.push('Rotate any Gemini API key that previously lived in .env.local')
  }
  if (!gemini?.selectedModel && !gemini?.configuredLocally) {
    blockers.push('Gemini image model not verified')
  }
  if (gemini?.probe && gemini.probe.ok === false && gemini.probe.status === 429) {
    blockers.push(
      'Gemini image quota/rate limit (HTTP 429) — enable billing or wait before --live generation',
    )
  }
  if ((publishedJobs[0]?.n ?? 0) < 45) {
    blockers.push(`Published Public50 jobs ${publishedJobs[0]?.n ?? 0}/50 (need generation+publish)`)
  }
  if (!integrity.ok) blockers.push(...integrity.issues)

  const report = {
    generatedAt: new Date().toISOString(),
    selectedCount: selected?.products?.length ?? 0,
    geminiModel: gemini?.selectedModel || null,
    generationMode: generation?.mode || null,
    generationSuccess: generation?.success ?? null,
    generationFailed: generation?.failed ?? null,
    publishMode: publish?.mode || null,
    publishedCount: publishedJobs[0]?.n ?? publish?.published ?? 0,
    visibilityMode: visibility?.mode || null,
    publicVisibleTotal: visibleRows[0]?.visible ?? null,
    publicHiddenTotal: hiddenRows[0]?.hidden ?? null,
    selectedVisibleCount: selectedVisible[0]?.n ?? null,
    integrity,
    blockers,
    acceptance: {
      exactly50Selected: selected?.products?.length === 50,
      storefrontVisibilityApplied: visibility?.mode === 'applied',
      selectedAreVisible:
        visibility?.mode === 'applied' ? selectedVisible[0]?.n === 50 : null,
      publishedJobs: publishedJobs[0]?.n ?? 0,
      stockUnchanged: integrity.ok,
    },
  }

  writeJson('verify-report.json', report)

  const md = `# Public 50 AI Launch — Delivery Report

Generated: ${report.generatedAt}

## Selection
- Selected: ${report.selectedCount}
- Mode: ${selected?.mode || 'n/a'}

## Gemini
- Model: ${report.geminiModel || 'NOT VERIFIED'}
- Key rotation required: ${gemini?.rotationRequired ? 'YES' : 'no'}

## Generation
- Mode: ${report.generationMode || 'n/a'}
- Success: ${report.generationSuccess}
- Failed: ${report.generationFailed}

## Publish
- Mode: ${report.publishMode || 'n/a'}
- Published jobs: ${report.publishedCount}

## Visibility
- Mode: ${report.visibilityMode || 'n/a'}
- Public visible: ${report.publicVisibleTotal}
- Public hidden: ${report.publicHiddenTotal}
- Selected visible: ${report.selectedVisibleCount}

## Integrity
- OK: ${integrity.ok}
- Issues: ${integrity.issues?.join('; ') || 'none'}

## Blockers
${blockers.length ? blockers.map((b) => `- ${b}`).join('\n') : '- none'}

## Rollback
- Visibility: \`npm run ai:public50:rollback-visibility -- --apply\`
- Images: \`npm run ai:public50:rollback-images -- --apply\`

Do not claim production readiness if blockers remain or live generation/publish incomplete.
`
  const fs = await import('node:fs')
  const path = await import('node:path')
  const { reportsDir, ensureReportsDir } = await import('./lib/env.mjs')
  ensureReportsDir()
  fs.writeFileSync(path.join(reportsDir, 'DELIVERY_REPORT.md'), md)

  console.log(JSON.stringify(report, null, 2))
  if (blockers.length) process.exitCode = 2
  await pool.end()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
