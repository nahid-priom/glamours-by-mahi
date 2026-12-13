import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, MessageSquareQuote } from 'lucide-react'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'
import {
  listProductReviewsPublic,
  submitProductReview,
} from '../repositories/product-reviews.repository'
import { StarPicker } from './StarPicker'

function formatReviewDate(iso: string) {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso))
  } catch {
    return ''
  }
}

export function ProductReviewsSection({ productId }: { productId: string }) {
  const { toast } = useToast()
  const qc = useQueryClient()
  const [rating, setRating] = useState(0)
  const [name, setName] = useState('')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [showWritten, setShowWritten] = useState(false)

  const { data, isLoading } = useQuery({
    queryKey: ['storefront', 'product-reviews', productId],
    queryFn: () => listProductReviewsPublic(productId),
    enabled: Boolean(productId),
    staleTime: 30_000,
  })

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ['storefront', 'product-reviews', productId] })
    await qc.invalidateQueries({ queryKey: ['admin', 'product-reviews', productId] })
  }

  const saveRating = useMutation({
    mutationFn: (nextRating: number) =>
      submitProductReview({
        productId,
        rating: nextRating,
        reviewerName: name.trim() || 'Guest',
        title: '',
        body: '',
      }),
    onSuccess: async () => {
      toast('Rating saved')
      await refresh()
    },
    onError: (err) => {
      toast(err instanceof Error ? err.message : 'Could not save rating', 'error')
    },
  })

  const saveReview = useMutation({
    mutationFn: () =>
      submitProductReview({
        productId,
        rating: rating > 0 ? rating : 5,
        reviewerName: name.trim() || 'Guest',
        title,
        body,
      }),
    onSuccess: async () => {
      setName('')
      setTitle('')
      setBody('')
      setShowWritten(false)
      toast('Review saved — thanks!')
      await refresh()
    },
    onError: (err) => {
      toast(err instanceof Error ? err.message : 'Could not submit review', 'error')
    },
  })

  const average = data?.average ?? 0
  const count = data?.count ?? 0
  const items = data?.items ?? []
  const busy = saveRating.isPending || saveReview.isPending

  return (
    <section className="mt-16 border-t border-[#22171C]/8 pt-12 lg:mt-20 lg:pt-16" id="reviews">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.28em] text-[var(--sf-muted)]">
            Ratings &amp; reviews
          </p>
          <h2 className="mt-2 font-serif text-2xl text-[var(--sf-ink)] sm:text-3xl">
            What customers say
          </h2>
        </div>
        {count > 0 ? (
          <div className="flex items-center gap-3 rounded-2xl border border-[var(--sf-border)] bg-white px-4 py-3">
            <StarPicker value={Math.round(average)} readOnly size="md" />
            <div>
              <p className="text-lg font-semibold text-[var(--sf-ink)]">{average.toFixed(1)}</p>
              <p className="text-xs text-[var(--sf-muted)]">
                {count} rating{count === 1 ? '' : 's'}
              </p>
            </div>
          </div>
        ) : null}
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[0.95fr_1.05fr]">
        <div className="space-y-4 rounded-3xl border border-[var(--sf-border)] bg-white p-5 sm:p-6">
          {/* Rating-only — separate from written review */}
          <div>
            <h3 className="text-sm font-semibold text-[var(--sf-ink)]">Rate this product</h3>
            <p className="mt-1 text-xs text-[var(--sf-muted)]">
              Stars e click kore <span className="font-medium text-[var(--sf-ink)]">Save rating</span>{' '}
              dabao — review lekha lagbe na.
            </p>
            <div className="mt-4">
              <StarPicker
                value={rating}
                onChange={setRating}
                size="lg"
              />
            </div>
            <button
              type="button"
              disabled={busy || rating < 1}
              onClick={() => saveRating.mutate(rating)}
              className={cn(
                'mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full',
                'bg-[var(--sf-ink)] text-sm font-semibold text-white transition',
                'hover:bg-[var(--sf-primary)] disabled:opacity-50',
              )}
            >
              {saveRating.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                'Save rating'
              )}
            </button>
          </div>

          <div className="border-t border-[var(--sf-border)] pt-4">
            {!showWritten ? (
              <button
                type="button"
                onClick={() => setShowWritten(true)}
                className="text-sm font-medium text-[var(--sf-primary)] underline-offset-2 hover:underline"
              >
                + Add a written review (optional)
              </button>
            ) : (
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (rating < 1) {
                    toast('Please select a star rating first', 'error')
                    return
                  }
                  if (!body.trim() && !title.trim()) {
                    toast('Write a short review, or use Save rating above', 'error')
                    return
                  }
                  saveReview.mutate()
                }}
              >
                <h3 className="text-sm font-semibold text-[var(--sf-ink)]">Written review</h3>
                <p className="text-xs text-[var(--sf-muted)]">Optional — rating already selected above.</p>

                <label className="block text-sm">
                  <span className="mb-1.5 block font-medium text-[var(--sf-ink)]">Name (optional)</span>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={80}
                    placeholder="Your name"
                    className="w-full rounded-xl border border-[var(--sf-border)] px-3 py-2.5 text-sm outline-none focus:border-[var(--sf-primary)] focus:ring-2 focus:ring-[var(--sf-primary-soft)]"
                  />
                </label>

                <label className="block text-sm">
                  <span className="mb-1.5 block font-medium text-[var(--sf-ink)]">Title</span>
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={120}
                    placeholder="Short summary"
                    className="w-full rounded-xl border border-[var(--sf-border)] px-3 py-2.5 text-sm outline-none focus:border-[var(--sf-primary)] focus:ring-2 focus:ring-[var(--sf-primary-soft)]"
                  />
                </label>

                <label className="block text-sm">
                  <span className="mb-1.5 block font-medium text-[var(--sf-ink)]">Review</span>
                  <textarea
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    maxLength={2000}
                    rows={4}
                    placeholder="What did you like or dislike?"
                    className="w-full resize-y rounded-xl border border-[var(--sf-border)] px-3 py-2.5 text-sm outline-none focus:border-[var(--sf-primary)] focus:ring-2 focus:ring-[var(--sf-primary-soft)]"
                  />
                </label>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className={cn(
                      'inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full',
                      'bg-[var(--sf-primary)] text-sm font-semibold text-white transition',
                      'hover:opacity-90 disabled:opacity-50',
                    )}
                  >
                    {saveReview.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      'Submit review'
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowWritten(false)}
                    className="h-11 rounded-full border border-[var(--sf-border)] px-4 text-sm text-[var(--sf-muted)]"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

        <div className="space-y-4">
          {isLoading ? (
            <p className="text-sm text-[var(--sf-muted)]">Loading ratings…</p>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[var(--sf-border)] bg-white/70 px-6 py-14 text-center">
              <MessageSquareQuote className="h-9 w-9 text-[var(--sf-primary)]" strokeWidth={1.4} />
              <p className="mt-3 text-sm font-medium text-[var(--sf-ink)]">No ratings yet</p>
              <p className="mt-1 text-xs text-[var(--sf-muted)]">
                Be the first to rate this product.
              </p>
            </div>
          ) : (
            items.map((review) => (
              <article
                key={review.id}
                className="rounded-2xl border border-[var(--sf-border)] bg-white px-4 py-4 sm:px-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <StarPicker value={review.rating} readOnly size="sm" />
                    <span className="text-sm font-semibold text-[var(--sf-ink)]">
                      {review.reviewerName}
                    </span>
                    {!review.title && !review.body ? (
                      <span className="rounded-full bg-[var(--sf-primary-soft)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--sf-primary)]">
                        Rating only
                      </span>
                    ) : null}
                  </div>
                  <time className="text-xs text-[var(--sf-muted)]">
                    {formatReviewDate(review.createdAt)}
                  </time>
                </div>
                {review.title ? (
                  <h4 className="mt-2 text-sm font-medium text-[var(--sf-ink)]">{review.title}</h4>
                ) : null}
                {review.body ? (
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--sf-muted)]">
                    {review.body}
                  </p>
                ) : null}
              </article>
            ))
          )}
        </div>
      </div>
    </section>
  )
}
