import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, EyeOff, Loader2, Star, Trash2 } from 'lucide-react'
import { useToast } from '@/components/ui/toast'
import { Button } from '@/components/ui/button'
import {
  listProductReviewsAdmin,
  setProductReviewPublished,
  softDeleteProductReview,
} from '../repositories/product-reviews.repository'
import { StarPicker } from './StarPicker'

function formatReviewDate(iso: string) {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso))
  } catch {
    return ''
  }
}

/** POS / Products edit — shows website reviews under the product. */
export function ProductRatingReviewsAdmin({ productId }: { productId: string }) {
  const { toast } = useToast()
  const qc = useQueryClient()
  const queryKey = ['admin', 'product-reviews', productId] as const

  const { data, isLoading, isError, error } = useQuery({
    queryKey,
    queryFn: () => listProductReviewsAdmin(productId),
    enabled: Boolean(productId),
    staleTime: 15_000,
  })

  const invalidate = () => qc.invalidateQueries({ queryKey })

  const togglePublish = useMutation({
    mutationFn: ({ id, next }: { id: string; next: boolean }) =>
      setProductReviewPublished(id, next),
    onSuccess: async () => {
      toast('Review visibility updated')
      await invalidate()
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Update failed', 'error'),
  })

  const remove = useMutation({
    mutationFn: (id: string) => softDeleteProductReview(id),
    onSuccess: async () => {
      toast('Review removed')
      await invalidate()
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Delete failed', 'error'),
  })

  const items = data?.items ?? []
  const average = data?.average ?? 0
  const count = data?.count ?? 0

  return (
    <section className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#111827]">Product rating &amp; reviews</h2>
          <p className="mt-1 text-sm text-[#6B7280]">
            Reviews submitted from the website product page.
          </p>
        </div>
        {count > 0 ? (
          <div className="flex items-center gap-2 rounded-xl bg-[#FFF7ED] px-3 py-2 text-sm">
            <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
            <span className="font-semibold text-[#111827]">{average.toFixed(1)}</span>
            <span className="text-[#6B7280]">
              · {count} review{count === 1 ? '' : 's'}
            </span>
          </div>
        ) : null}
      </div>

      {isLoading ? (
        <div className="mt-6 flex items-center gap-2 text-sm text-[#6B7280]">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading reviews…
        </div>
      ) : isError ? (
        <p className="mt-6 text-sm text-[#B91C1C]">
          {error instanceof Error
            ? error.message
            : 'Could not load reviews. Apply the product_reviews migration if needed.'}
        </p>
      ) : items.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-[#E5E7EB] bg-[#F9FAFB] px-4 py-8 text-center text-sm text-[#6B7280]">
          No ratings or reviews yet for this product.
        </p>
      ) : (
        <ul className="mt-5 space-y-3">
          {items.map((review) => (
            <li
              key={review.id}
              className="rounded-xl border border-[#E5E7EB] bg-[#FCFCFD] px-4 py-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StarPicker value={review.rating} readOnly size="sm" />
                    <span className="text-sm font-semibold text-[#111827]">
                      {review.reviewerName}
                    </span>
                    {review.isPublished === false ? (
                      <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#92400E]">
                        Hidden
                      </span>
                    ) : (
                      <span className="rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#166534]">
                        Live
                      </span>
                    )}
                  </div>
                  {review.title ? (
                    <p className="mt-1.5 text-sm font-medium text-[#111827]">{review.title}</p>
                  ) : null}
                  {review.body ? (
                    <p className="mt-1 text-sm text-[#4B5563]">{review.body}</p>
                  ) : null}
                  <p className="mt-2 text-xs text-[#9CA3AF]">
                    {formatReviewDate(review.createdAt)}
                    {review.reviewerPhone ? ` · ${review.reviewerPhone}` : ''}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 px-2"
                    disabled={togglePublish.isPending}
                    onClick={() =>
                      togglePublish.mutate({
                        id: review.id,
                        next: review.isPublished === false,
                      })
                    }
                    title={review.isPublished === false ? 'Publish on website' : 'Hide from website'}
                  >
                    {review.isPublished === false ? (
                      <Eye className="h-3.5 w-3.5" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5" />
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 px-2 text-[#B91C1C]"
                    disabled={remove.isPending}
                    onClick={() => {
                      if (window.confirm('Remove this review?')) remove.mutate(review.id)
                    }}
                    title="Delete review"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
