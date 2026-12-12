/**
 * AmarSolution cutover branches only.
 * Legacy storefront branches (GGM, ZT, etc.) must never appear in ops UI.
 */
export const AMAR_BRANCH_CODES = ['HQ', 'BNG', 'JAM', 'GP', 'MTJ'] as const

export type AmarBranchCode = (typeof AMAR_BRANCH_CODES)[number]

const AMAR_CODE_SET = new Set<string>(AMAR_BRANCH_CODES)

export function isAmarBranchCode(code: string | null | undefined): boolean {
  if (!code) return false
  return AMAR_CODE_SET.has(code.trim().toUpperCase())
}

export function filterAmarBranches<T extends { code: string | null }>(branches: T[]): T[] {
  return branches.filter((b) => isAmarBranchCode(b.code))
}
