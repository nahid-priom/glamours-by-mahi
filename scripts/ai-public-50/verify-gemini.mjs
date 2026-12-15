#!/usr/bin/env node
/**
 * Verify Gemini image model availability (server-side only).
 * Does not print API keys. Reports if GEMINI_API_KEY is present in .env.local (rotate).
 */
import {
  createAuthedSupabase,
  createPool,
  env,
  organizationId,
  readEnvFile,
  signInAdmin,
  writeJson,
} from './lib/env.mjs'

const CANDIDATES = [
  'gemini-2.5-flash-image',
  'gemini-3.1-flash-image',
  'gemini-nano-banana-2.1',
  'gemini-nano-banana-3',
]

function keyExposureReport() {
  const local = readEnvFile('.env.local')
  const example = readEnvFile('.env.example')
  const inLocal = Boolean(local.GEMINI_API_KEY)
  const inExample = Boolean(example.GEMINI_API_KEY)
  const inVite = Object.keys({ ...local, ...process.env }).some(
    (k) => k.startsWith('VITE_') && k.includes('GEMINI'),
  )
  return {
    geminiKeyInEnvLocal: inLocal,
    geminiKeyInEnvExample: inExample,
    viteGeminiVarsPresent: inVite,
    rotationRequired: inLocal || inVite,
    note: inLocal
      ? 'GEMINI_API_KEY found in .env.local — rotate key and keep only in Supabase Edge secrets.'
      : 'No GEMINI_API_KEY in .env.local (good). Configure Edge secrets only.',
  }
}

async function listModels(apiKey, apiBase) {
  const url = `${apiBase.replace(/\/$/, '')}/v1beta/models?pageSize=200`
  const res = await fetch(url, { headers: { 'x-goog-api-key': apiKey } })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`ListModels failed (${res.status}): ${text.slice(0, 300)}`)
  }
  const payload = await res.json()
  const names = (payload.models || []).map((m) => String(m.name || '').replace(/^models\//, ''))
  return names
}

async function probeImage(apiKey, apiBase, model) {
  // 1x1 PNG
  const pngBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
  const url = `${apiBase.replace(/\/$/, '')}/v1beta/models/${model}:generateContent`
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: 'Create a tiny clean studio product photo of this item. Preserve identity. No text.',
            },
            { inlineData: { mimeType: 'image/png', data: pngBase64 } },
          ],
        },
      ],
      generationConfig: {
        responseModalities: ['IMAGE'],
        imageConfig: { aspectRatio: '1:1' },
      },
    }),
  })
  const text = await res.text()
  let payload
  try {
    payload = JSON.parse(text)
  } catch {
    payload = { raw: text.slice(0, 400) }
  }
  const parts = payload?.candidates?.[0]?.content?.parts || []
  const hasImage = parts.some((p) => p.inlineData?.data || p.inline_data?.data)
  return {
    ok: res.ok && hasImage,
    status: res.status,
    hasImage,
    error: res.ok ? null : text.slice(0, 400),
  }
}

async function main() {
  const exposure = keyExposureReport()
  const apiKey = env.GEMINI_API_KEY?.trim()
  const apiBase =
    env.GEMINI_API_BASE_URL?.trim() || 'https://generativelanguage.googleapis.com'
  const preferred = env.GEMINI_IMAGE_MODEL?.trim() || ''

  const report = {
    verifiedAt: new Date().toISOString(),
    exposure,
    configuredLocally: Boolean(apiKey),
    preferredEnvModel: preferred || null,
    availableCandidates: [],
    selectedModel: null,
    probe: null,
    edgeSecretReminder:
      'Set Edge secrets: GEMINI_API_KEY, GEMINI_API_BASE_URL, GEMINI_IMAGE_MODEL, GEMINI_TEXT_MODEL. Never use VITE_ for Gemini.',
    aiSettingsUpdated: false,
  }

  if (!apiKey) {
    report.blocker =
      'No GEMINI_API_KEY available in process env / .env.local for verification. Configure Edge secrets and re-run with a server-side key for ListModels/probe, or verify via AI Settings → Test Image after secrets are set.'
    writeJson('gemini-verify.json', report)
    console.log(JSON.stringify(report, null, 2))
    process.exitCode = 2
    return
  }

  const names = await listModels(apiKey, apiBase)
  const imageish = names.filter(
    (n) => /image|banana|imagen/i.test(n) || CANDIDATES.includes(n),
  )
  report.availableCandidates = CANDIDATES.filter((c) => names.includes(c))
  report.listedImageishSample = imageish.slice(0, 30)

  const order = [
    ...(preferred ? [preferred] : []),
    ...CANDIDATES,
    ...imageish.filter((n) => !CANDIDATES.includes(n)),
  ]
  const tried = []
  let rateLimited = false
  for (const model of order) {
    if (!names.includes(model) && model !== preferred) continue
    if (tried.includes(model)) continue
    tried.push(model)
    const probe = await probeImage(apiKey, apiBase, model)
    if (probe.ok) {
      report.selectedModel = model
      report.probe = { model, ...probe }
      break
    }
    if (probe.status === 429) rateLimited = true
    tried.push(`${model}:fail:${probe.status}`)
  }
  report.tried = tried

  // If probes are rate-limited but ListModels confirms candidates, pick primary GA model.
  if (!report.selectedModel && rateLimited) {
    const fallback =
      order.find((m) => names.includes(m)) || report.availableCandidates[0] || null
    if (fallback) {
      report.selectedModel = fallback
      report.probe = {
        model: fallback,
        ok: false,
        status: 429,
        hasImage: false,
        error: 'Rate limited during probe; model selected from ListModels only',
      }
      report.warning =
        'Image probe returned HTTP 429. Model ID accepted from ListModels; re-run probe later before mass --live generation.'
    }
  }

  if (!report.selectedModel) {
    report.blocker = 'No candidate image model returned image data'
    writeJson('gemini-verify.json', report)
    console.log(JSON.stringify(report, null, 2))
    process.exitCode = 2
    return
  }

  // Persist into ai_settings when DB reachable
  try {
    const pool = createPool()
    await pool.query(
      `INSERT INTO ai_settings (organization_id, image_model, text_model, enabled)
       VALUES ($1, $2, coalesce($3, 'gemini-flash-latest'), true)
       ON CONFLICT (organization_id) DO UPDATE
         SET image_model = EXCLUDED.image_model,
             updated_at = timezone('utc', now())`,
      [organizationId, report.selectedModel, env.GEMINI_TEXT_MODEL?.trim() || null],
    )
    await pool.end()
    report.aiSettingsUpdated = true
  } catch (err) {
    report.aiSettingsUpdateError = String(err.message || err)
  }

  // Optional Edge test if admin session works
  try {
    const supabase = createAuthedSupabase()
    await signInAdmin(supabase)
    const { data, error } = await supabase.functions.invoke('ai-test-connection', {
      body: { mode: 'image' },
    })
    report.edgeTest = { ok: !error, data, error: error?.message || null }
  } catch (err) {
    report.edgeTest = { ok: false, error: String(err.message || err) }
  }

  writeJson('gemini-verify.json', report)
  // Never write the key
  console.log(JSON.stringify(report, null, 2))
  if (exposure.rotationRequired) {
    console.error('\nSECURITY: Rotate Gemini API key — it was present in local/client-reachable env.')
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
