import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, ImageIcon, Shield } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { supabase } from '@/lib/supabase/client'
import { useAuth } from '@/features/auth/auth-session'
import { useAIPermissions } from '../hooks/use-ai-permissions'
import { AIImageComparison } from '../components/AIImageComparison'
import { aiRepository } from '../repositories/ai.repository'

// AI tables may not yet be in generated database.ts — untyped client access.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any

type SelectedRow = {
  product_id: string
  base_sku: string | null
  name: string
  category_name: string | null
  status: string | null
  job_id: string | null
  generated_storage_path: string | null
  source_storage_path: string | null
  previewUrl?: string | null
  sourceUrl?: string | null
}

async function loadPublic50Snapshot(orgId: string) {
  const { count: visible, error: e1 } = await db
    .from('products')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', orgId)
    .is('deleted_at', null)
    .eq('is_public_visible', true)
  if (e1) throw e1

  const { count: hidden, error: e2 } = await db
    .from('products')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', orgId)
    .is('deleted_at', null)
    .eq('is_public_visible', false)
  if (e2) throw e2

  const { data: jobs, error: e3 } = await db
    .from('ai_generation_jobs')
    .select(
      'id, product_id, status, generated_storage_path, source_storage_path, idempotency_key, published_at',
    )
    .eq('organization_id', orgId)
    .like('idempotency_key', 'public50:%')
    .order('created_at', { ascending: false })
    .limit(200)
  if (e3) throw e3

  const productIds = [
    ...new Set(
      ((jobs ?? []) as Array<{ product_id: string | null }>)
        .map((j) => j.product_id)
        .filter(Boolean),
    ),
  ] as string[]

  let products: Array<{
    id: string
    name: string
    base_sku: string | null
    categories: { name: string } | Array<{ name: string }> | null
  }> = []
  if (productIds.length) {
    const { data, error } = await db
      .from('products')
      .select('id, name, base_sku, category_id, categories(name)')
      .in('id', productIds)
    if (error) throw error
    products = (data ?? []) as typeof products
  }

  const byProduct = new Map(products.map((p) => [p.id, p]))
  const latestByProduct = new Map<
    string,
    {
      id: string
      product_id: string
      status: string
      generated_storage_path: string | null
      source_storage_path: string | null
    }
  >()
  for (const job of (jobs ?? []) as Array<{
    id: string
    product_id: string | null
    status: string
    generated_storage_path: string | null
    source_storage_path: string | null
  }>) {
    if (!job.product_id) continue
    if (!latestByProduct.has(job.product_id)) latestByProduct.set(job.product_id, { ...job, product_id: job.product_id })
  }

  const rows: SelectedRow[] = [...latestByProduct.entries()].map(([productId, job]) => {
    const p = byProduct.get(productId)
    const cat = p?.categories
    const categoryName = Array.isArray(cat) ? cat[0]?.name ?? null : cat?.name ?? null
    return {
      product_id: productId,
      base_sku: p?.base_sku ?? null,
      name: p?.name ?? productId,
      category_name: categoryName,
      status: job.status,
      job_id: job.id,
      generated_storage_path: job.generated_storage_path,
      source_storage_path: job.source_storage_path,
    }
  })

  const counts = {
    jobs: latestByProduct.size,
    ready: rows.filter((r) => r.status === 'ready').length,
    approved: rows.filter((r) => r.status === 'approved').length,
    published: rows.filter((r) => r.status === 'published').length,
    failed: rows.filter((r) => r.status === 'failed').length,
    visible: visible ?? 0,
    hidden: hidden ?? 0,
  }

  return { rows, counts }
}

export function AIPublic50Page() {
  const { profile } = useAuth()
  const organizationId = profile?.organization_id ?? ''
  const perms = useAIPermissions()
  const [selectedJob, setSelectedJob] = useState<SelectedRow | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const query = useQuery({
    queryKey: ['ai', 'public50', organizationId],
    enabled: Boolean(organizationId) && perms.canAccess,
    queryFn: () => loadPublic50Snapshot(organizationId),
  })

  const counts = query.data?.counts
  const reviewPair = useMemo(() => selectedJob, [selectedJob])

  async function loadPreview(row: SelectedRow) {
    setBusy('preview')
    setNotice(null)
    try {
      let previewUrl: string | null = null
      let sourceUrl: string | null = null
      if (row.generated_storage_path) {
        previewUrl = await aiRepository.signedGeneratedImageUrl(row.generated_storage_path)
      }
      if (row.source_storage_path) {
        const { data } = await supabase.storage
          .from('product-images')
          .createSignedUrl(row.source_storage_path, 3600)
        sourceUrl = data?.signedUrl ?? null
      }
      setSelectedJob({ ...row, previewUrl, sourceUrl })
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Preview failed')
    } finally {
      setBusy(null)
    }
  }

  async function approveSelected() {
    if (!selectedJob?.job_id || !perms.canApprove) return
    setBusy('approve')
    try {
      await aiRepository.approveJob(selectedJob.job_id)
      setNotice('Approved')
      await query.refetch()
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Approve failed')
    } finally {
      setBusy(null)
    }
  }

  async function publishSelected() {
    if (!selectedJob?.job_id || !organizationId || !perms.canPublish) return
    setBusy('publish')
    try {
      await aiRepository.publishApprovedImage({
        orgId: organizationId,
        productId: selectedJob.product_id,
        jobId: selectedJob.job_id,
        previewSignedUrl: selectedJob.previewUrl,
      })
      setNotice(
        'Published via catalog upload. For AVIF derivatives on all 50, run: npm run ai:public50:publish -- --live --approve-ready',
      )
      await query.refetch()
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Publish failed')
    } finally {
      setBusy(null)
    }
  }

  if (!perms.canAccess) {
    return <p className="text-sm text-muted-foreground">AI Studio access required.</p>
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-primary">Public 50</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">AI Product Image Launch</h1>
        <p className="mt-1 max-w-2xl text-sm text-[#5D687A]">
          Controlled launch for 50 storefront products. Bulk generate/publish/visibility cutover runs
          via npm scripts (dry-run by default). This panel shows live job and visibility counts.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Public visible" value={counts?.visible} />
        <Stat label="Public hidden" value={counts?.hidden} />
        <Stat label="Public50 jobs" value={counts?.jobs} />
        <Stat label="Published" value={counts?.published} />
      </div>

      <div className="rounded-xl border border-border bg-white p-4">
        <div className="flex items-start gap-2">
          <Shield className="mt-0.5 h-4 w-4 text-primary" aria-hidden />
          <div className="space-y-2 text-sm text-[#374151]">
            <p className="font-medium">Operator commands (server / CI)</p>
            <pre className="overflow-x-auto rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-[#111827]">
{`npm run ai:public50:select
npm run ai:public50:verify-gemini
npm run ai:public50:seed-prompts
npm run ai:public50:generate -- --live
npm run ai:public50:publish -- --live --approve-ready
npm run ai:public50:visibility -- --apply
npm run ai:public50:verify`}
            </pre>
            <p className="text-xs text-[#6B7280]">
              Reports write to <code>reports/public-50/</code> (gitignored). Gemini keys must stay in
              Edge secrets only — rotate if ever placed in <code>.env.local</code>.
            </p>
          </div>
        </div>
      </div>

      {notice ? (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{notice}</p>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-border bg-white">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="text-sm font-semibold">Public50 jobs</h2>
            <Button type="button" variant="outline" size="sm" onClick={() => query.refetch()}>
              Refresh
            </Button>
          </div>
          <div className="max-h-[420px] overflow-auto">
            {query.isLoading ? (
              <p className="p-4 text-sm text-muted-foreground">Loading…</p>
            ) : query.data?.rows.length ? (
              <ul className="divide-y divide-border">
                {query.data.rows.map((row) => (
                  <li key={row.product_id}>
                    <button
                      type="button"
                      className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-slate-50"
                      onClick={() => void loadPreview(row)}
                    >
                      <ImageIcon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{row.name}</span>
                        <span className="block text-xs text-[#6B7280]">
                          {row.base_sku || '—'} · {row.category_name || '—'} · {row.status}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="p-4 text-sm text-muted-foreground">
                No <code>public50:</code> jobs yet. Run the select + generate scripts.
              </p>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-white p-4">
          <h2 className="text-sm font-semibold">Review</h2>
          {reviewPair?.previewUrl || reviewPair?.sourceUrl ? (
            <div className="mt-3 space-y-3">
              <AIImageComparison
                originalUrl={reviewPair.sourceUrl ?? null}
                generatedUrl={reviewPair.previewUrl ?? null}
              />
              <div className="flex flex-wrap gap-2">
                {perms.canApprove ? (
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy !== null || reviewPair.status === 'published'}
                    onClick={() => void approveSelected()}
                  >
                    {busy === 'approve' ? 'Approving…' : 'Approve'}
                  </Button>
                ) : null}
                {perms.canPublish ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy !== null}
                    onClick={() => void publishSelected()}
                  >
                    {busy === 'publish' ? 'Publishing…' : 'Publish (single)'}
                  </Button>
                ) : null}
                <Button type="button" size="sm" variant="ghost" asChild>
                  <Link to="/ai/library">Open library</Link>
                </Button>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">
              Select a job to compare original vs AI output.
              {busy === 'preview' ? ' Loading preview…' : null}
            </p>
          )}
          <div className="mt-4 flex items-center gap-2 text-xs text-[#6B7280]">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Visibility cutover and AVIF batch publish stay in CLI for safety.
          </div>
        </div>
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value?: number }) {
  return (
    <div className="rounded-xl border border-border bg-white px-4 py-3">
      <p className="text-[11px] font-medium uppercase tracking-wide text-[#6B7280]">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value ?? '—'}</p>
    </div>
  )
}
