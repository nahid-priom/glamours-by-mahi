import { supabase } from '@/lib/supabase/client'
import { uploadProductImage } from '@/features/products/repositories/catalog.repository'
import type {
  AICategoryPrompt,
  AIDraftSession,
  AIGenerationJob,
  AIModelReference,
  AISettings,
  GenerateProductImageInput,
  GenerateProductImageResult,
  JobStatus,
  TestConnectionInput,
  TestConnectionResult,
} from '../types'

const AI_GENERATED_BUCKET = 'ai-generated-images'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any

async function currentUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getUser()
  return data.user?.id ?? null
}

export async function getOrCreateSettings(): Promise<AISettings> {
  const { data, error } = await db.rpc('ai_get_or_create_settings')
  if (error) throw error
  return data as AISettings
}

export async function fetchSettings(orgId: string): Promise<AISettings | null> {
  const { data, error } = await db
    .from('ai_settings')
    .select('*')
    .eq('organization_id', orgId)
    .maybeSingle()
  if (error) throw error
  return (data as AISettings | null) ?? null
}

export async function updateSettings(
  id: string,
  patch: Partial<
    Pick<
      AISettings,
      | 'enabled'
      | 'image_model'
      | 'text_model'
      | 'approval_required'
      | 'brand_instructions'
      | 'photography_style'
      | 'generation_mode'
      | 'daily_org_limit'
      | 'daily_user_limit'
      | 'monthly_budget_usd'
      | 'max_concurrent'
      | 'default_aspect_ratio'
    >
  >,
): Promise<AISettings> {
  const userId = await currentUserId()
  const { data, error } = await db
    .from('ai_settings')
    .update({ ...patch, updated_by: userId })
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return data as AISettings
}

export async function listGenerationJobs(orgId: string, limit = 50): Promise<AIGenerationJob[]> {
  const { data, error } = await db
    .from('ai_generation_jobs')
    .select('*')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return (data ?? []) as AIGenerationJob[]
}

export async function getGenerationJob(jobId: string): Promise<AIGenerationJob | null> {
  const { data, error } = await db.from('ai_generation_jobs').select('*').eq('id', jobId).maybeSingle()
  if (error) throw error
  return (data as AIGenerationJob | null) ?? null
}

export async function listCategoryPrompts(orgId: string): Promise<AICategoryPrompt[]> {
  const { data, error } = await db
    .from('ai_category_prompts')
    .select('*')
    .eq('organization_id', orgId)
    .order('updated_at', { ascending: false })
  if (error) throw error
  return (data ?? []) as AICategoryPrompt[]
}

export async function listModelReferences(orgId: string): Promise<AIModelReference[]> {
  const { data, error } = await db
    .from('ai_model_references')
    .select('*')
    .eq('organization_id', orgId)
    .order('name', { ascending: true })
  if (error) throw error
  return (data ?? []) as AIModelReference[]
}

export async function listDraftSessions(orgId: string): Promise<AIDraftSession[]> {
  const { data, error } = await db
    .from('ai_draft_sessions')
    .select('*')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false })
    .limit(20)
  if (error) throw error
  return (data ?? []) as AIDraftSession[]
}

export async function signedGeneratedImageUrl(
  storagePath: string,
  expiresIn = 3600,
): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(AI_GENERATED_BUCKET)
    .createSignedUrl(storagePath, expiresIn)
  if (error || !data?.signedUrl) return null
  return data.signedUrl
}

export async function generateProductImage(
  input: GenerateProductImageInput,
): Promise<GenerateProductImageResult> {
  const { data, error } = await supabase.functions.invoke('ai-generate-product-image', {
    body: input,
  })
  if (error) throw error
  const payload = data as GenerateProductImageResult & { error?: string }
  if (payload?.error) throw new Error(payload.error)
  return payload
}

export async function testAiConnection(input?: TestConnectionInput): Promise<TestConnectionResult> {
  const { data, error } = await supabase.functions.invoke('ai-test-connection', {
    body: input ?? {},
  })
  if (error) throw error
  const payload = (data ?? {}) as Record<string, unknown>
  if (typeof payload.error === 'string' && typeof payload.ok !== 'boolean') {
    throw new Error(payload.error)
  }
  return payload as unknown as TestConnectionResult
}

export async function approveJob(jobId: string): Promise<AIGenerationJob> {
  const userId = await currentUserId()
  const now = new Date().toISOString()
  const { data, error } = await db
    .from('ai_generation_jobs')
    .update({
      status: 'approved' satisfies JobStatus,
      approved_by: userId,
      approved_at: now,
    })
    .eq('id', jobId)
    .select('*')
    .single()
  if (error) throw error
  return data as AIGenerationJob
}

export async function rejectJob(jobId: string): Promise<AIGenerationJob> {
  const { data, error } = await db
    .from('ai_generation_jobs')
    .update({ status: 'rejected' satisfies JobStatus })
    .eq('id', jobId)
    .select('*')
    .single()
  if (error) throw error
  return data as AIGenerationJob
}

export async function cancelJob(jobId: string): Promise<AIGenerationJob> {
  const { data, error } = await db
    .from('ai_generation_jobs')
    .update({ status: 'cancelled' satisfies JobStatus })
    .eq('id', jobId)
    .select('*')
    .single()
  if (error) throw error
  return data as AIGenerationJob
}

export async function publishApprovedImage(params: {
  orgId: string
  productId: string
  jobId: string
  variantId?: string | null
  previewSignedUrl?: string | null
}): Promise<AIGenerationJob> {
  const job = await getGenerationJob(params.jobId)
  if (!job?.generated_storage_path) {
    throw new Error('No generated image to publish')
  }

  let downloadUrl = params.previewSignedUrl ?? null
  if (!downloadUrl) {
    downloadUrl = await signedGeneratedImageUrl(job.generated_storage_path)
  }
  if (!downloadUrl) throw new Error('Could not access generated image')

  const res = await fetch(downloadUrl)
  if (!res.ok) throw new Error('Failed to download generated image')
  const blob = await res.blob()
  const ext = job.generated_storage_path.split('.').pop()?.toLowerCase() || 'jpg'
  const mime =
    ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg'
  const file = new File([blob], `ai-generated.${ext}`, { type: mime })

  const { data: priorCover } = await db
    .from('product_images')
    .select('id, storage_path')
    .eq('product_id', params.productId)
    .is('deleted_at', null)
    .is('variant_id', null)
    .eq('is_cover', true)
    .maybeSingle()

  const uploaded = await uploadProductImage(params.orgId, params.productId, file, {
    isCover: !params.variantId,
    variantId: params.variantId ?? null,
  })

  const { invalidateStorefrontCache } = await import(
    '@/features/storefront/storefront.service'
  )
  invalidateStorefrontCache()

  const now = new Date().toISOString()
  const usageMetadata = {
    ...((job.usage_metadata as Record<string, unknown> | null) ?? {}),
    publish_rollback: {
      prior_cover_id: priorCover?.id ?? null,
      prior_cover_path: priorCover?.storage_path ?? null,
      published_at: now,
    },
  }
  const { data, error } = await db
    .from('ai_generation_jobs')
    .update({
      status: 'published' satisfies JobStatus,
      published_product_image_id: uploaded.id,
      published_at: now,
      usage_metadata: usageMetadata,
    })
    .eq('id', params.jobId)
    .select('*')
    .single()
  if (error) throw error
  return data as AIGenerationJob
}

export const aiRepository = {
  getOrCreateSettings,
  fetchSettings,
  updateSettings,
  listGenerationJobs,
  getGenerationJob,
  listCategoryPrompts,
  listModelReferences,
  listDraftSessions,
  signedGeneratedImageUrl,
  generateProductImage,
  testAiConnection,
  approveJob,
  rejectJob,
  cancelJob,
  publishApprovedImage,
}