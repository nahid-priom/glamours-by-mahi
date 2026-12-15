import { useQuery } from '@tanstack/react-query'
import { fetchShopFilterCategories } from '../repositories/menu-categories.repository'

export const PUBLIC_STOREFRONT_CATEGORIES_KEY = [
  'storefront',
  'shop-filter-categories',
] as const

/**
 * Master public storefront category dataset (all active categories).
 * Independent of Navbar `show_in_menu` selection.
 * Shares the Shop filter query key to avoid duplicate requests.
 */
export function usePublicStorefrontCategories() {
  return useQuery({
    queryKey: PUBLIC_STOREFRONT_CATEGORIES_KEY,
    queryFn: fetchShopFilterCategories,
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  })
}
