import { useCallback, useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, RefreshCw, Sparkles, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AppImage } from '@/components/common/AppImage'
import { cn } from '@/lib/utils'
import { invalidateStorefrontCache } from '@/features/storefront/storefront.service'
import { aiService } from '../services/ai.service'
import { useAIGeneration } from '../hooks/use-ai-generation'
import { useAIPermissions } from '../hooks/use-ai-permissions'
import type { JobStatus } from '../types'
import { AIImageComparison } from './AIImageComparison'
import { AIGenerationStatus } from './AIGenerationStatus'

type Props = {
  orgId: string
  productId?: string | null
  variantId?: string | null
  categoryId?: string | null
  sourcePreviewUrl?: string | null
  sourceStoragePath?: string | null
  sourceBucket?: 'product-images' | 'ai-generated-images'
  strategyLabel?: string | null
  onPublished?: () => void
  className?: string
}

export function AIImageGenerator({
  orgId,
  productId,
  variantId,
  categoryId,
  sourcePreviewUrl,
  sourceStoragePath,
  sourceBucket = 'product-images',
  strategyLabel,
  onPublished,
  className,
}: Props) {
  const perms = useAIPermissions()
  const { generate } = useAIGeneration(orgId)
  const qc = useQueryClient()

  const [jobId, setJobId] = useState<string | null>(null)
  const [status, setStatus] = useState<JobStatus | string | null>(null)
  const [generatedUrl, setGeneratedUrl] = useState<string | null>(null)
  const [actionBusy, setActionBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const settingsQuery = useQuery({
    queryKey: ['ai', 'settings', orgId],
    queryFn: () => aiService.fetchSettings(orgId),
    enabled: Boolean(orgId),
  })

  const approvalRequired = settingsQuery.data?.approval_required !== false

  const canRun = Boolean(
    perms.canGenerate && sourceStoragePath && orgId && !sourceStoragePath.startsWith('http'),
  )

  const resetLocal = useCallback(() => {
    setJobId(null)
    setStatus(null)
    setGeneratedUrl(null)
    setNotice(null)
  }, [])

  useEffect(() => {
    resetLocal()
  }, [sourceStoragePath, resetLocal])

  const onGenerate = async (forceRegenerate?: boolean) => {
    if (!sourceStoragePath) return
    setNotice(null)
    const idempotencyKey =
      forceRegenerate || !jobId ? crypto.randomUUID() : jobId

    try {
      const result = await generate.mutateAsync({
        product_id: productId ?? null,
        variant_id: variantId ?? null,
        category_id: categoryId ?? null,
        source_storage_path: sourceStoragePath,
        source_bucket: sourceBucket,
        force_regenerate: Boolean(forceRegenerate),
        idempotency_key: idempotencyKey,
      })
      setJobId(result.jobId)
      setStatus(result.status)
      setGeneratedUrl(result.previewSignedUrl)
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Generation failed')
    }
  }

  const showComparison =
    status === 'ready' || status === 'approved' || (generatedUrl && status === 'published')

  const primaryAction = useMemo(() => {
    if (!showComparison || !jobId) return null
    if (perms.canApprove && perms.canPublish && productId) {
      return approvalRequired ? 'approve_publish' : 'publish'
    }
    if (perms.canPublish && productId && !approvalRequired) return 'publish'
    if (perms.canApprove) return 'approve'
    if (status === 'ready') return 'submit'
    return null
  }, [approvalRequired, perms, productId, showComparison, jobId, status])

  async function onApprovePublish() {
    if (!jobId || !productId) return
    setActionBusy(true)
    setNotice(null)
    try {
      if (approvalRequired) {
        await aiService.approveJob(jobId)
      }
      await aiService.publishApprovedImage({
        orgId,
        productId,
        jobId,
        variantId: variantId ?? null,
        previewSignedUrl: generatedUrl,
      })
      setStatus('published')
      invalidateStorefrontCache()
      await qc.invalidateQueries({ queryKey: ['products'] })
      onPublished?.()
      setNotice('Published to product catalog.')
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Publish failed')
    } finally {
      setActionBusy(false)
    }
  }

  async function onApproveOnly() {
    if (!jobId) return
    setActionBusy(true)
    try {
      const job = await aiService.approveJob(jobId)
      setStatus(job.status)
      setNotice('Approved for publishing.')
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Approve failed')
    } finally {
      setActionBusy(false)
    }
  }

  async function onDiscard() {
    if (!jobId) {
      resetLocal()
      return
    }
    setActionBusy(true)
    try {
      await aiService.cancelJob(jobId)
      resetLocal()
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Could not discard')
    } finally {
      setActionBusy(false)
    }
  }

  if (!perms.canGenerate) return null

  return (
    <div
      className={cn(
        'mt-3 rounded-xl border border-primary/15 bg-gradient-to-br from-primary/5 to-transparent p-3',
        className,
      )}
    >
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Sparkles className="h-4 w-4 text-primary" aria-hidden />
        <p className="text-xs font-semibold text-primary">Mahi AI Studio</p>
        {strategyLabel ? (
          <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-[#6B7280] ring-1 ring-border">
            {strategyLabel}
          </span>
        ) : null}
        {status ? <AIGenerationStatus status={status} /> : null}
      </div>

      <SourcePreviewRow label="Source" url={sourcePreviewUrl ?? null} />

      <Button
        type="button"
        size="sm"
        className="mt-2"
        disabled={!canRun || generate.isPending || actionBusy}
        onClick={() => void onGenerate(false)}
      >
        {generate.isPending ? (
          <>
            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            Generating…
          </>
        ) : (
          <>
            <Sparkles className="mr-1.5 h-3.5 w-3.5" />
            Generate studio image
          </>
        )}
      </Button>

      {!sourceStoragePath ? (
        <p className="mt-1 text-[10px] text-[#6B7280]">Upload a product photo first to use AI.</p>
      ) : null}

      {showComparison ? (
        <div className="mt-3">
          <AIImageComparison
            originalUrl={sourcePreviewUrl ?? null}
            generatedUrl={generatedUrl}
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {primaryAction === 'approve_publish' ? (
              <Button
                type="button"
                size="sm"
                disabled={actionBusy || !productId}
                onClick={() => void onApprovePublish()}
              >
                Approve &amp; publish
              </Button>
            ) : null}
            {primaryAction === 'publish' ? (
              <Button
                type="button"
                size="sm"
                disabled={actionBusy || !productId}
                onClick={() => void onApprovePublish()}
              >
                Publish to catalog
              </Button>
            ) : null}
            {primaryAction === 'approve' ? (
              <Button type="button" size="sm" disabled={actionBusy} onClick={() => void onApproveOnly()}>
                Approve
              </Button>
            ) : null}
            {primaryAction === 'submit' ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={actionBusy}
                onClick={() => setNotice('Submitted for approval. A reviewer will publish when ready.')}
              >
                Submit for approval
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={generate.isPending || actionBusy}
              onClick={() => void onGenerate(true)}
            >
              <RefreshCw className="mr-1 h-3.5 w-3.5" />
              Regenerate
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-[#6B7280]"
              disabled={actionBusy}
              onClick={() => void onDiscard()}
            >
              <Trash2 className="mr-1 h-3.5 w-3.5" />
              Discard
            </Button>
          </div>
        </div>
      ) : null}

      {notice ? <p className="mt-2 text-xs text-[#6B7280]">{notice}</p> : null}
      {generate.isError && !notice ? (
        <p className="mt-2 text-xs text-[#E11D48]">Generation failed. Try again.</p>
      ) : null}
    </div>
  )
}

function SourcePreviewRow({ label, url }: { label: string; url: string | null }) {
  return (
    <div className="flex items-center gap-3">
      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-border bg-white">
        {url ? (
          <AppImage src={url} alt={label} className="h-full w-full" aspectRatio="square" />
        ) : (
          <div className="flex h-full items-center justify-center text-[9px] text-[#9CA3AF]">
            No image
          </div>
        )}
      </div>
      <p className="text-[11px] text-[#6B7280]">Uses your uploaded photo as the source reference.</p>
    </div>
  )
}