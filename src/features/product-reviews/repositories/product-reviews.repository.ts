import { storefrontSupabase, supabase } from '@/lib/supabase/client'
import type {
  ProductReview,
  ProductReviewSummary,
  SubmitProductReviewInput,
} from '../types'

type UntypedRpc = (
  fn: string,
  args?: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error: { message?: string } | null }>

/** Storefront / customer Auth for public reads + submit. */
const storefrontRpc = storefrontSupabase.rpc.bind(storefrontSupabase) as unknown as UntypedRpc

function mapReview(raw: Record<string, unknown>): ProductReview {
  return {
    id: String(raw.id ?? ''),
    rating: Number(raw.rating ?? 0),
    title: typeof raw.title === 'string' ? raw.title : String(raw.title ?? ''),
    body: typeof raw.body === 'string' ? raw.body : String(raw.body ?? ''),
    reviewerName: String(
      raw.reviewerName ?? raw.reviewer_name ?? 'Customer',
    ),
    reviewerPhone:
      (raw.reviewerPhone as string | null | undefined) ??
      (raw.reviewer_phone as string | null | undefined) ??
      null,
    isPublished:
      typeof raw.isPublished === 'boolean'
        ? raw.isPublished
        : typeof raw.is_published === 'boolean'
          ? raw.is_published
          : true,
    createdAt: String(raw.createdAt ?? raw.created_at ?? new Date().toISOString()),
  }
}

export type ProductRatingSummaryMap = Record<
  string,
  { average: number; count: number }
>

export async function fetchProductRatingSummaries(
  productIds: string[],
): Promise<ProductRatingSummaryMap> {
  const ids = [...new Set(productIds.map((id) => id.trim()).filter(Boolean))]
  if (ids.length === 0) return {}

  const { data, error } = await storefrontRpc('get_product_rating_summaries', {
    p_product_ids: ids,
  })
  if (error) {
    if (/get_product_rating_summaries|schema cache|PGRST/i.test(error.message ?? '')) {
      return {}
    }
    throw error
  }

  const raw = (data ?? {}) as Record<string, { average?: number; count?: number }>
  const out: ProductRatingSummaryMap = {}
  for (const [id, row] of Object.entries(raw)) {
    const count = Number(row?.count ?? 0)
    const average = Number(row?.average ?? 0)
    if (count > 0 && average > 0) {
      out[id] = { average, count }
    }
  }
  return out
}

export async function listProductReviewsPublic(
  productId: string,
  limit = 40,
): Promise<ProductReviewSummary> {
  const { data, error } = await storefrontRpc('list_product_reviews_public', {
    p_product_id: productId,
    p_limit: limit,
  })
  if (error) throw error
  const payload = (data ?? {}) as {
    items?: Array<Record<string, unknown>>
    average?: number
    count?: number
  }
  return {
    items: (payload.items ?? []).map(mapReview),
    average: Number(payload.average ?? 0),
    count: Number(payload.count ?? 0),
  }
}

export async function submitProductReview(
  input: SubmitProductReviewInput,
): Promise<ProductReview> {
  const { data, error } = await storefrontRpc('submit_product_review', {
    p_product_id: input.productId,
    p_rating: input.rating,
    p_reviewer_name: input.reviewerName.trim(),
    p_body: input.body?.trim() ?? '',
    p_title: input.title?.trim() ?? '',
    p_reviewer_phone: input.reviewerPhone?.trim() || null,
  })
  if (error) throw error
  return mapReview((data ?? {}) as Record<string, unknown>)
}

/** Staff view — all non-deleted reviews for a product in the current org. */
export async function listProductReviewsAdmin(
  productId: string,
): Promise<ProductReviewSummary> {
  const { data, error } = await supabase
    .from('product_reviews' as never)
    .select(
      'id, rating, title, body, reviewer_name, reviewer_phone, is_published, created_at',
    )
    .eq('product_id', productId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(100)

  if (error) {
    // Table / schema cache not ready — fall back to public list.
    if (/product_reviews|schema cache|PGRST/i.test(error.message)) {
      return listProductReviewsPublic(productId, 100)
    }
    throw error
  }

  const rows = (data ?? []) as Array<Record<string, unknown>>
  const items = rows.map(mapReview)
  const count = items.length
  const average =
    count === 0
      ? 0
      : Math.round(
          (items.reduce((sum, item) => sum + item.rating, 0) / count) * 10,
        ) / 10

  return { items, average, count }
}

export async function setProductReviewPublished(
  reviewId: string,
  isPublished: boolean,
): Promise<void> {
  const { error } = await supabase
    .from('product_reviews' as never)
    .update({
      is_published: isPublished,
      updated_at: new Date().toISOString(),
    } as never)
    .eq('id', reviewId)
  if (error) throw error
}

export async function softDeleteProductReview(reviewId: string): Promise<void> {
  const { error } = await supabase
    .from('product_reviews' as never)
    .update({
      deleted_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    } as never)
    .eq('id', reviewId)
  if (error) throw error
}
