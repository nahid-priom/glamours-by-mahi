import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Heart } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useCart } from '../cart.context'
import { cartService } from '../cart.service'
import { storefrontService } from '../storefront.service'
import { ProductCard } from '../components/ProductCard'
import { Skeleton } from '@/components/ui/skeleton'

export function AccountWishlistPage() {
  const { wishlistIds } = useCart()

  const wishlistEntries = useMemo(() => cartService.getWishlist(), [wishlistIds])
  const orderedIds = useMemo(
    () => wishlistEntries.map((w) => w.productId),
    [wishlistEntries],
  )

  const { data: products = [], isLoading } = useQuery({
    queryKey: ['account', 'wishlist', orderedIds],
    queryFn: () =>
      storefrontService.getProductsByIds(orderedIds, Math.max(orderedIds.length, 1)),
    enabled: orderedIds.length > 0,
  })

  if (wishlistIds.size === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-[#22171C]/15 bg-white py-16 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#FF3F7F]/10">
          <Heart className="h-7 w-7 text-[#FF3F7F]" />
        </div>
        <h2 className="mt-4 font-serif text-2xl text-[#22171C]">Your wishlist is empty</h2>
        <p className="mt-2 text-sm text-[#6B7280]">Save pieces you love and shop them anytime.</p>
        <Link to="/shop">
          <Button className="mt-6 rounded-full">Explore Collection</Button>
        </Link>
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {Array.from({ length: Math.min(wishlistIds.size, 4) }).map((_, i) => (
          <Skeleton key={i} className="aspect-[4/5] rounded-[28px]" />
        ))}
      </div>
    )
  }

  const missing = wishlistIds.size - products.length

  return (
    <div className="space-y-5">
      <div className="rounded-3xl border border-[#22171C]/8 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="font-serif text-2xl text-[#22171C]">Wishlist</h2>
        <p className="mt-1 text-sm text-[#6B7280]">
          {wishlistIds.size} saved item{wishlistIds.size === 1 ? '' : 's'}
        </p>
        {missing > 0 ? (
          <p className="mt-2 text-xs text-[#9A8A92]">
            {missing} saved item{missing === 1 ? ' is' : 's are'} no longer available in the shop.
          </p>
        ) : null}
      </div>

      {products.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#22171C]/15 bg-white py-12 text-center">
          <p className="text-sm text-[#6B7280]">
            Saved items could not be loaded. They may be unavailable right now.
          </p>
          <Link to="/shop">
            <Button className="mt-5 rounded-full">Browse shop</Button>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  )
}
