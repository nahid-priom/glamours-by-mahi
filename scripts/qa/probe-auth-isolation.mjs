/**
 * Smoke-check: dual Supabase auth storage keys stay isolated.
 * Run: node scripts/qa/probe-auth-isolation.mjs
 */
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const clientSrc = readFileSync(resolve(root, 'src/lib/supabase/client.ts'), 'utf8')

const staffKey = clientSrc.match(/STAFF_AUTH_STORAGE_KEY\s*=\s*'([^']+)'/)?.[1]
const customerKey = clientSrc.match(/CUSTOMER_AUTH_STORAGE_KEY\s*=\s*'([^']+)'/)?.[1]

const checks = [
  ['staff storage key defined', Boolean(staffKey)],
  ['customer storage key defined', Boolean(customerKey)],
  ['keys differ', staffKey !== customerKey],
  ['staff client uses staff key', clientSrc.includes(`storageKey: STAFF_AUTH_STORAGE_KEY`)],
  ['customer client uses customer key', clientSrc.includes(`storageKey: CUSTOMER_AUTH_STORAGE_KEY`)],
  ['storefront detectSessionInUrl false', /storefrontSupabase[\s\S]*detectSessionInUrl:\s*false/.test(clientSrc)],
]

const accountService = readFileSync(
  resolve(root, 'src/features/storefront/account/account.service.ts'),
  'utf8',
)
const authSession = readFileSync(resolve(root, 'src/features/auth/auth-session.tsx'), 'utf8')
const guard = readFileSync(resolve(root, 'src/app/guards/AdminAuthGuard.tsx'), 'utf8')

checks.push(
  ['account uses storefrontSupabase', accountService.includes('storefrontSupabase')],
  ['customer logout is local scope', accountService.includes("signOut({ scope: 'local' })")],
  ['staff logout is local scope', authSession.includes("signOut({ scope: 'local' })")],
  ['staff logout preserves storefront cache', authSession.includes("root !== 'storefront'")],
  ['missing staff profile → login redirect', guard.includes("reason: !profile ? 'no_staff_profile'")],
)

let failed = 0
for (const [label, ok] of checks) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`)
  if (!ok) failed += 1
}

console.log(`\n${staffKey}  |  ${customerKey}`)
if (failed) {
  console.error(`\n${failed} check(s) failed`)
  process.exit(1)
}
console.log('\nAuth isolation smoke checks passed.')
