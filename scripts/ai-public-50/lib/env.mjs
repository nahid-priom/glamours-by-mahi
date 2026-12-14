import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { Pool } from 'pg'

// lib/ → ai-public-50/ → scripts/ → repo root
export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
export const reportsDir = path.join(root, 'reports', 'public-50')

export function readEnvFile(filename) {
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

export const env = {
  ...readEnvFile('.env.local'),
  ...readEnvFile('.env.e2e.local'),
  ...process.env,
}

export const organizationId =
  env.MIGRATION_ORG_ID?.trim() || 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'

export function required(name) {
  const value = env[name]?.trim()
  if (!value) throw new Error(`Missing ${name}`)
  return value
}

export function hasFlag(flag) {
  return process.argv.includes(flag)
}

export function ensureReportsDir() {
  fs.mkdirSync(reportsDir, { recursive: true })
  return reportsDir
}

export function writeJson(name, data) {
  ensureReportsDir()
  const file = path.join(reportsDir, name)
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`)
  return file
}

export function writeCsv(name, rows, columns) {
  ensureReportsDir()
  const file = path.join(reportsDir, name)
  const escape = (v) => {
    const s = v == null ? '' : String(v)
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`
    return s
  }
  const lines = [columns.join(',')]
  for (const row of rows) {
    lines.push(columns.map((c) => escape(row[c])).join(','))
  }
  fs.writeFileSync(file, `${lines.join('\n')}\n`)
  return file
}

export function readJson(name, fallback = null) {
  const file = path.join(reportsDir, name)
  if (!fs.existsSync(file)) return fallback
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

export function createPool() {
  return new Pool({
    connectionString: required('DATABASE_URL'),
    ssl: { rejectUnauthorized: false },
    max: 8,
  })
}

export function createAuthedSupabase() {
  const url = required('VITE_SUPABASE_URL')
  const key =
    env.VITE_SUPABASE_ANON_KEY?.trim() ||
    env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    required('VITE_SUPABASE_PUBLISHABLE_KEY')
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export async function signInAdmin(supabase) {
  const email = required('E2E_ADMIN_EMAIL')
  const password = required('E2E_ADMIN_PASSWORD')
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw error
  return data.session
}

export function categorizeLabel(categoryName = '') {
  const n = categoryName.toLowerCase()
  if (/saree|three\s*piece|dress|kurti|fashion|apparel|garment|abaya|lehenga/.test(n)) {
    return 'fashion'
  }
  if (/lipstick|cosmetic|makeup|beauty/.test(n)) return 'cosmetics'
  if (/cream|serum|skincare|skin\s*care|lotion|moisturizer/.test(n)) return 'skincare'
  if (/perfume|fragrance|attar|scent/.test(n)) return 'perfume'
  if (/bag|jewellery|jewelry|accessor|watch|sandal|shoe/.test(n)) return 'accessories'
  return 'other'
}

export function strategyForCategory(bucket) {
  if (bucket === 'fashion') return 'fashion_model'
  if (bucket === 'cosmetics' || bucket === 'skincare' || bucket === 'perfume') {
    return 'cosmetics_studio'
  }
  return 'clean_studio'
}

export const CATEGORY_PROMPTS = {
  fashion_model: {
    aspect: '3:4',
    prompt:
      'Professional adult fashion catalogue photograph. Preserve the exact garment color, fabric, embroidery, print, neckline, sleeves, borders and construction from the source image. Do not invent unseen garment pieces. Premium studio background, soft lighting, Glamours Gallery by Mahi luxury look. No text, logos, or watermarks.',
  },
  cosmetics_studio: {
    aspect: '1:1',
    prompt:
      'Luxury beauty product studio photograph. Preserve the exact packaging, brand name, label text, shade, quantity and container shape from the source image. Do not alter claims or branding. Premium soft lighting, realistic shadows, clean champagne/white studio set. No invented text.',
  },
  clean_studio: {
    aspect: '1:1',
    prompt:
      'Neutral professional e-commerce product photograph. Preserve exact product identity, colors and details from the source. Clean studio background, soft even lighting, no props, no text, no watermarks.',
  },
}
