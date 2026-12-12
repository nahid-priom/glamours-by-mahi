import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import { listCategories } from '@/features/products/repositories/catalog.repository'
import {
  listFinancialAccounts,
  listPaymentMethods,
  listPosCatalogue,
} from '../repositories/pos.repository'

const PAGE_SIZE = 24

export function usePosCatalogue(
  branchId: string | null | undefined,
  search?: string | null,
  categoryId?: string | null,
) {
  const q = (search ?? '').trim()
  const cat = categoryId?.trim() || null
  return useInfiniteQuery({
    queryKey: [...queryKeys.posProducts(branchId ?? 'none'), q || null, cat],
    queryFn: ({ pageParam, signal }) =>
      listPosCatalogue({
        branchId: branchId!,
        cursor: pageParam ?? null,
        pageSize: PAGE_SIZE,
        search: q || null,
        categoryId: cat,
        signal,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: Boolean(branchId),
    staleTime: 30_000,
  })
}

/** Active categories for POS filter chips (server-side, not derived from current page). */
export function usePosCategories(enabled: boolean) {
  return useQuery({
    queryKey: ['pos-categories'],
    queryFn: async () => {
      const { items } = await listCategories({ pageSize: 100, activeOnly: true })
      return items.map((c) => ({ id: c.id, name: c.name }))
    },
    enabled,
    staleTime: 60_000,
  })
}

export function usePosPaymentMethods() {
  return useQuery({
    queryKey: queryKeys.posPaymentMethods,
    queryFn: listPaymentMethods,
    staleTime: 60_000,
  })
}

export function usePosFinancialAccounts(branchId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.posFinancialAccounts(branchId ?? 'none'),
    queryFn: () => listFinancialAccounts(branchId),
    enabled: Boolean(branchId),
    staleTime: 60_000,
  })
}
