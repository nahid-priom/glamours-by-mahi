import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Heart } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useCart } from '../cart.context'
import { storefrontService } from '../storefront.service'
import { ProductCard } from '../components/ProductCard'
import { Skeleton } from '@/components/ui/skeleton'
import { useAccount } from './account.context'
import { fetchWishlistProductIds } from './account.service'

export function AccountWishlistPage() {
  const { session } = useAccount()
  const { syncAccountWishlist, wishlistIds } = useCart()

  const {
    data: orderedIds = [],
    isLoading: idsLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['account', 'wishlist-ids', session?.authUserId],
    queryFn: fetchWishlistProductIds,
    enabled: Boolean(session?.authUserId),
  })

  useEffect(() => {
    if (!session) return
    void syncAccountWishlist().then(() => {
      void refetch()
    })
  }, [session, syncAccountWishlist, refetch])

  useEffect(() => {
    const onChanged = () => {
      void refetch()
    }
    window.addEventListener('ggbm:wishlist-account-changed', onChanged)
    return () => window.removeEventListener('ggbm:wishlist-account-changed', onChanged)
  }, [refetch])

  // Prefer synced cart mirror (already pruned to shop-visible) when available
  const displayIds =
    wishlistIds.size > 0 ? [...wishlistIds] : orderedIds.length > 0 ? orderedIds : []

  const { data: products = [], isLoading: productsLoading } = useQuery({
    queryKey: ['account', 'wishlist-products', displayIds],
    queryFn: () => storefrontService.getProductsByIds(displayIds, Math.max(displayIds.length, 1)),
    enabled: displayIds.length > 0,
  })

  const isLoading = idsLoading || (displayIds.length > 0 && productsLoading)
  const visibleCount = products.length

  if (isError) {
    return (
      <div className="rounded-3xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-900">
        <p>{(error as Error)?.message || 'Could not load your account wishlist.'}</p>
        <Button className="mt-4 rounded-full" onClick={() => void refetch()}>
          Retry
        </Button>
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="aspect-[4/5] rounded-[28px]" />
        ))}
      </div>
    )
  }

  if (visibleCount === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-[#22171C]/15 bg-white py-16 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#FF3F7F]/10">
          <Heart className="h-7 w-7 text-[#FF3F7F]" />
        </div>
        <h2 className="mt-4 font-serif text-2xl text-[#22171C]">Your wishlist is empty</h2>
        <p className="mt-2 text-sm text-[#6B7280]">
          Save pieces while signed in — they stay with your account across devices.
        </p>
        <Link to="/shop">
          <Button className="mt-6 rounded-full">Explore Collection</Button>
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div className="rounded-3xl border border-[#22171C]/8 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="font-serif text-2xl text-[#22171C]">My Wishlist</h2>
        <p className="mt-1 text-sm text-[#6B7280]">
          {visibleCount} saved item{visibleCount === 1 ? '' : 's'} on your account
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
        {products.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </div>
  )
}
