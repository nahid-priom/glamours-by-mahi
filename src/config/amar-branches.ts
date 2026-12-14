/**
 * AmarSolution cutover branches only — single SSOT for ERP branch switcher,
 * product/stock scope, and storefront showroom cards.
 *
 * Amar business IDs (exact) and Mahi UUIDs must stay in lockstep for products,
 * stock, sales, and purchases. Display names may change; IDs never do.
 *
 * Order (1–5, Head Office first, then four showrooms):
 *   1 HQ  / 942  → Head Office
 *   2 BNG / 969  → Showroom 01
 *   3 JAM / 1150 → Showroom 02
 *   4 GP  / 1530 → Showroom 03
 *   5 MTJ / 1893 → Showroom 04
 *
 * Legacy storefront branches (GGM, ZT, etc.) must never appear in ops UI.
 */

export const AMAR_ORG_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' as const

export const AMAR_BRANCH_CODES = ['HQ', 'BNG', 'JAM', 'GP', 'MTJ'] as const

export type AmarBranchCode = (typeof AMAR_BRANCH_CODES)[number]

export type AmarBranchDefinition = {
  /** 1-based Amar switcher order (Head Office = 1). */
  sortOrder: number
  code: AmarBranchCode
  /** Exact Amar Solutions business / bussiness_id. */
  amarBusinessId: number
  /** Canonical Mahi `branches.id` UUID — never recreate. */
  branchId: string
  /** Label shown in ERP branch switcher (matches Amar 1–5 + showroom cards). */
  displayName: string
  /** Historical Amar Solutions business name. */
  amarName: string
  isHeadOffice: boolean
  address: string
  phones: string[]
  /** Category line used on storefront showroom cards (retail only). */
  subtitle: string | null
  directionsUrl: string
}

export const AMAR_BRANCHES: readonly AmarBranchDefinition[] = [
  {
    sortOrder: 1,
    code: 'HQ',
    amarBusinessId: 942,
    branchId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1',
    displayName: 'Head Office',
    amarName: 'Head Office Glamorous Gallery By Mahi',
    isHeadOffice: true,
    address: 'Dhaka',
    phones: [],
    subtitle: null,
    directionsUrl: '',
  },
  {
    sortOrder: 2,
    code: 'BNG',
    amarBusinessId: 969,
    branchId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2',
    displayName: 'Showroom 01',
    amarName: 'Branch 01 Glamorous Gallery By Mahi',
    isHeadOffice: false,
    address: 'Bashundhara City Shopping Mall, Level 3, Block B, Shop No 38',
    phones: ['01901384372', '01901384373'],
    subtitle: 'Skin Care + Makeup Items',
    directionsUrl: '',
  },
  {
    sortOrder: 3,
    code: 'JAM',
    amarBusinessId: 1150,
    branchId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb3',
    displayName: 'Showroom 02',
    amarName: 'Branch 02 Glamorous Gallery By Mahi',
    isHeadOffice: false,
    address: 'Bashundhara City Shopping Mall, Level 5, Block D, Shop No 4, 5, 16',
    phones: ['01901384374', '01901384375'],
    subtitle: 'Saree, Three-Piece, Two-Piece, Western, Shoes, Bag',
    directionsUrl: '',
  },
  {
    sortOrder: 4,
    code: 'GP',
    amarBusinessId: 1530,
    branchId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb4',
    displayName: 'Showroom 03',
    amarName: 'Branch 03 Glamorous Gallery By Mahi',
    isHeadOffice: false,
    address: 'Jamuna Future Park, Level 1, Block B, Shop 035A (1B-035A)',
    phones: ['01901384379'],
    subtitle: 'Cosmetics, Skin Care, Shoes, Saree, Three-Piece, Western Dress',
    directionsUrl: '',
  },
  {
    sortOrder: 5,
    code: 'MTJ',
    amarBusinessId: 1893,
    branchId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb5',
    displayName: 'Showroom 04',
    amarName: 'Glamorous Gallery By Mahi (Branch 04)',
    isHeadOffice: false,
    address:
      'Centre Point, Level: 2, Shop: A08 & B09 (Beside of Crown Plaza), Uttara, Dhaka (Near Airport)',
    phones: ['01901384370'],
    subtitle: 'Skin Care, Shoes, Bag, Saree, Three-Piece, Western, Gown, Jewellery',
    directionsUrl: '',
  },
] as const

const AMAR_CODE_SET = new Set<string>(AMAR_BRANCH_CODES)

const BY_CODE = new Map(AMAR_BRANCHES.map((b) => [b.code, b]))
const BY_BRANCH_ID = new Map(AMAR_BRANCHES.map((b) => [b.branchId, b]))
const BY_AMAR_BUSINESS_ID = new Map(
  AMAR_BRANCHES.map((b) => [String(b.amarBusinessId), b]),
)

export const AMAR_HEAD_OFFICE_BRANCH_ID = AMAR_BRANCHES[0]!.branchId

export function isAmarBranchCode(code: string | null | undefined): boolean {
  if (!code) return false
  return AMAR_CODE_SET.has(code.trim().toUpperCase())
}

export function getAmarBranchByCode(
  code: string | null | undefined,
): AmarBranchDefinition | undefined {
  if (!code) return undefined
  return BY_CODE.get(code.trim().toUpperCase() as AmarBranchCode)
}

export function getAmarBranchById(
  branchId: string | null | undefined,
): AmarBranchDefinition | undefined {
  if (!branchId) return undefined
  return BY_BRANCH_ID.get(branchId)
}

export function getAmarBranchByBusinessId(
  amarBusinessId: string | number | null | undefined,
): AmarBranchDefinition | undefined {
  if (amarBusinessId == null || amarBusinessId === '') return undefined
  return BY_AMAR_BUSINESS_ID.get(String(amarBusinessId))
}

/** Stable Amar 1–5 order (Head Office first, then Showroom 01–04). */
export function sortAmarBranches<T extends { code: string | null }>(branches: T[]): T[] {
  const rank = new Map(AMAR_BRANCH_CODES.map((code, i) => [code, i]))
  return [...branches].sort((a, b) => {
    const ca = (a.code ?? '').trim().toUpperCase()
    const cb = (b.code ?? '').trim().toUpperCase()
    return (rank.get(ca as AmarBranchCode) ?? 999) - (rank.get(cb as AmarBranchCode) ?? 999)
  })
}

export function filterAmarBranches<T extends { code: string | null }>(branches: T[]): T[] {
  return sortAmarBranches(branches.filter((b) => isAmarBranchCode(b.code)))
}

/** Retail showrooms only (Amar 2–5) — used by storefront footer cards. */
export function getAmarShowroomBranches(): AmarBranchDefinition[] {
  return AMAR_BRANCHES.filter((b) => !b.isHeadOffice)
}

export function amarBranchSwitcherLabel(
  branch: { id?: string; code?: string | null; name?: string | null },
): string {
  const fromId = branch.id ? getAmarBranchById(branch.id) : undefined
  if (fromId) return fromId.displayName
  const fromCode = getAmarBranchByCode(branch.code)
  if (fromCode) return fromCode.displayName
  return branch.name?.trim() || branch.code?.trim() || 'Branch'
}
