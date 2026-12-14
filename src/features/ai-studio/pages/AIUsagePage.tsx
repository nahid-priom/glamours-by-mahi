import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useAuth } from '@/features/auth/auth-session'
import { aiService } from '../services/ai.service'
import { useAIPermissions } from '../hooks/use-ai-permissions'

export function AIUsagePage() {
  const { profile } = useAuth()
  const orgId = profile?.organization_id ?? ''
  const perms = useAIPermissions()

  const jobsQ = useQuery({
    queryKey: ['ai', 'jobs', orgId, 'usage'],
    queryFn: () => aiService.listGenerationJobs(orgId, 500),
    enabled: Boolean(orgId) && perms.canViewUsage,
  })

  const stats = useMemo(() => {
    const jobs = jobsQ.data ?? []
    const counted = jobs.filter((j) =>
      ['queued', 'processing', 'ready', 'approved', 'published'].includes(j.status),
    )
    const failed = jobs.filter((j) => j.status === 'failed').length
    const cost = jobs.reduce((sum, j) => sum + (Number(j.estimated_cost_usd) || 0), 0)
    return { total: counted.length, failed, cost }
  }, [jobsQ.data])

  if (!perms.canViewUsage) {
    return <p className="text-sm text-[#6B7280]">Usage reports require ai.view_usage.</p>
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-lg font-bold text-[#111827]">Usage</h1>
        <p className="text-xs text-[#6B7280]">Generation volume and estimated cost (recent jobs)</p>
      </header>

      {jobsQ.isLoading ? (
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      ) : (
        <div className="grid gap-3 sm:grid-cols-3">
          <UsageCard label="Billable jobs" value={String(stats.total)} />
          <UsageCard label="Failed" value={String(stats.failed)} />
          <UsageCard label="Est. cost (USD)" value={stats.cost.toFixed(2)} />
        </div>
      )}
    </div>
  )
}

function UsageCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-white p-4">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-[#9CA3AF]">{label}</p>
      <p className="mt-1 text-xl font-bold text-primary">{value}</p>
    </div>
  )
}