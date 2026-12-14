import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useAuth } from '@/features/auth/auth-session'
import { AppImage } from '@/components/common/AppImage'
import { aiService } from '../services/ai.service'
import { AIGenerationStatus } from '../components/AIGenerationStatus'
import { useAIPermissions } from '../hooks/use-ai-permissions'

export function AILibraryPage() {
  const { profile } = useAuth()
  const orgId = profile?.organization_id ?? ''
  const perms = useAIPermissions()

  const jobsQ = useQuery({
    queryKey: ['ai', 'jobs', orgId],
    queryFn: () => aiService.listGenerationJobs(orgId, 100),
    enabled: Boolean(orgId) && perms.canViewJobs,
  })

  if (!perms.canViewJobs) {
    return <p className="text-sm text-[#6B7280]">You cannot view the generation library.</p>
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-lg font-bold text-[#111827]">Library</h1>
        <p className="text-xs text-[#6B7280]">Recent AI generation jobs for your organization</p>
      </header>

      {jobsQ.isLoading ? (
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      ) : !jobsQ.data?.length ? (
        <p className="rounded-xl border border-dashed border-border bg-white p-6 text-center text-xs text-[#6B7280]">
          No jobs yet.
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {jobsQ.data.map((job) => (
            <JobCard key={job.id} storagePath={job.generated_storage_path} jobId={job.id} status={job.status} />
          ))}
        </ul>
      )}
    </div>
  )
}

function JobCard({
  jobId,
  status,
  storagePath,
}: {
  jobId: string
  status: string
  storagePath: string | null
}) {
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!storagePath) {
        setUrl(null)
        return
      }
      const signed = await aiService.signedGeneratedImageUrl(storagePath)
      if (!cancelled) setUrl(signed)
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [storagePath])

  return (
    <li className="rounded-xl border border-border bg-white p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="truncate font-mono text-[10px] text-[#6B7280]">{jobId.slice(0, 10)}…</span>
        <AIGenerationStatus status={status} />
      </div>
      <div className="aspect-[3/4] overflow-hidden rounded-lg bg-slate-50">
        {url ? (
          <AppImage src={url} alt="" className="h-full w-full" aspectRatio="auto" />
        ) : (
          <div className="flex h-full items-center justify-center text-[10px] text-[#9CA3AF]">
            No preview
          </div>
        )}
      </div>
    </li>
  )
}