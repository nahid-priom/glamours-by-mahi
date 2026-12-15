export type JobStatus =
  | 'queued'
  | 'processing'
  | 'ready'
  | 'approved'
  | 'published'
  | 'failed'
  | 'rejected'
  | 'cancelled'

export type AIGenerationMode = 'manual' | 'smart_auto'

export type AIPromptStrategy = 'fashion_model' | 'cosmetics_studio' | 'clean_studio'

export type AISettings = {
  id: string
  organization_id: string
  enabled: boolean
  image_model: string | null
  text_model: string
  approval_required: boolean
  brand_instructions: string | null
  photography_style: string | null
  generation_mode: AIGenerationMode
  daily_org_limit: number
  daily_user_limit: number
  monthly_budget_usd: number
  max_concurrent: number
  default_aspect_ratio: string
  last_connection_ok: boolean | null
  last_connection_at: string | null
  last_connection_error: string | null
  created_at: string
  updated_at: string
  created_by: string | null
  updated_by: string | null
}

export type AIGenerationJob = {
  id: string
  organization_id: string
  branch_id: string | null
  product_id: string | null
  variant_id: string | null
  draft_session_id: string | null
  source_storage_path: string | null
  source_hash: string | null
  generated_storage_path: string | null
  published_product_image_id: string | null
  model_id: string | null
  prompt_snapshot: string | null
  prompt_version: number | null
  status: JobStatus
  idempotency_key: string | null
  attempt_count: number
  estimated_cost_usd: number | null
  usage_metadata: Record<string, unknown>
  error_code: string | null
  created_by: string | null
  approved_by: string | null
  created_at: string
  updated_at: string
  processing_at: string | null
  completed_at: string | null
  approved_at: string | null
  published_at: string | null
}

export type AICategoryPrompt = {
  id: string
  organization_id: string
  category_id: string
  strategy: AIPromptStrategy
  prompt: string
  aspect_ratio: string | null
  model_reference_id: string | null
  version: number
  is_published: boolean
  is_active: boolean
  created_at: string
  updated_at: string
}

export type AIModelReference = {
  id: string
  organization_id: string
  name: string
  storage_path: string
  style_tags: string[]
  is_default: boolean
  is_active: boolean
  consent_note: string | null
  created_at: string
  updated_at: string
}

export type AIDraftSession = {
  id: string
  organization_id: string
  user_id: string
  category_id: string | null
  expires_at: string
  bound_product_id: string | null
  created_at: string
  updated_at: string
}

export type GenerateProductImageInput = {
  product_id?: string | null
  variant_id?: string | null
  draft_session_id?: string | null
  source_storage_path: string
  source_bucket?: 'product-images' | 'ai-generated-images'
  category_id?: string | null
  force_regenerate?: boolean
  idempotency_key?: string
}

export type GenerateProductImageResult = {
  jobId: string
  status: JobStatus | string
  previewSignedUrl: string | null
  model: string | null
  error?: string
}

export type TestConnectionInput = {
  mode?: 'text' | 'image'
}

export type TestConnectionResult = {
  ok: boolean
  mode: string
  model: string
  configured: boolean
  error?: string
}