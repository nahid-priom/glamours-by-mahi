export type ProductReview = {
  id: string
  rating: number
  title: string
  body: string
  reviewerName: string
  reviewerPhone?: string | null
  isPublished?: boolean
  createdAt: string
}

export type ProductReviewSummary = {
  items: ProductReview[]
  average: number
  count: number
}

export type SubmitProductReviewInput = {
  productId: string
  rating: number
  reviewerName: string
  body?: string
  title?: string
  reviewerPhone?: string
}
