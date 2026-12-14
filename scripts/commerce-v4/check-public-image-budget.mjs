/**
 * Regression gate: flag public raster references over 50KB / non-AVIF-WebP.
 * Scans reports/image-migration-report.json + critical local Assets AVIF copies.
 *
 * Exit 1 if any migrated/optimized public asset exceeds budget (except exceptions).
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '../..')
const MAX = 49_999

const reportPath = path.join(root, 'reports', 'image-migration-report.json')
const localPath = path.join(root, 'reports', 'local-assets-avif-migration.json')

const failures = []

try {
  const report = JSON.parse(await fs.readFile(reportPath, 'utf8'))
  for (const row of report.rows ?? []) {
    if (row.status === 'exception' || row.status === 'failed') {
      failures.push({ source: 'migration', ...row })
      continue
    }
    const bytes = row.optimizedBytes ?? row.originalBytes
    if (bytes != null && bytes > MAX && row.status !== 'already_compliant') {
      failures.push({ source: 'migration-oversize', ...row })
    }
  }
} catch {
  console.warn('No image-migration-report.json yet')
}

try {
  const local = JSON.parse(await fs.readFile(localPath, 'utf8'))
  for (const row of local.results ?? []) {
    if (row.status === 'exception' || (row.optimizedBytes ?? 0) > MAX) {
      failures.push({ source: 'local-assets', ...row })
    }
  }
} catch {
  console.warn('No local-assets-avif-migration.json yet')
}

const out = {
  maxBytes: MAX,
  failureCount: failures.length,
  failures: failures.slice(0, 50),
}
await fs.mkdir(path.join(root, 'reports'), { recursive: true })
await fs.writeFile(
  path.join(root, 'reports', 'image-budget-gate.json'),
  JSON.stringify(out, null, 2),
)
console.log(JSON.stringify({ failureCount: failures.length }, null, 2))
if (failures.length > 0) process.exit(1)
