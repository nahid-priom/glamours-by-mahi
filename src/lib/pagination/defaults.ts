/** Default page sizes for large-data operational screens. */
export const PAGE_SIZES = {
  customers: 25,
  suppliers: 25,
  productList: 30,
  productGrid: 24,
  posCatalogue: 30,
  salesHistory: 50,
  purchaseHistory: 50,
  salesReturns: 50,
  inventory: 50,
  financialTransactions: 50,
  customerLedger: 50,
  supplierLedger: 50,
  reports: 50,
} as const

export type PageSizeKey = keyof typeof PAGE_SIZES

export function clampPageSize(size: number | undefined, fallback: number, max = 200): number {
  const n = Number(size ?? fallback)
  if (!Number.isFinite(n) || n < 1) return fallback
  return Math.min(Math.floor(n), max)
}

export function offsetForPage(page: number, pageSize: number): number {
  return (Math.max(1, page) - 1) * pageSize
}

export function hasMorePage(total: number, page: number, pageSize: number): boolean {
  return page * pageSize < total
}
