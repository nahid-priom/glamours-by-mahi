import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useAuth } from '@/features/auth/auth-session'
import { Button } from '@/components/ui/button'
import { aiService } from '../services/ai.service'
import { AIGenerationStatus } from '../components/AIGenerationStatus'
import { useAIPermissions } from '../hooks/use-ai-permissions'

export function AIDashboardPage() {
  const { profile } = useAuth()
  const orgId = profile?.organization_id ?? ''
  const perms = useAIPermissions()

  const settingsQ = useQuery({
    queryKey: ['ai', 'settings', orgId],
    queryFn: () => aiService.getOrCreateSettings(),
    enabled: Boolean(orgId),
  })

  const jobsQ = useQuery({
    queryKey: ['ai', 'jobs', orgId, 'recent'],
    queryFn: () => aiService.listGenerationJobs(orgId, 8),
    enabled: Boolean(orgId) && perms.canViewJobs,
  })

  const readyCount = (jobsQ.data ?? []).filter((j) => j.status === 'ready').length
  const failedCount = (jobsQ.data ?? []).filter((j) => j.status === 'failed').length

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-lg font-bold text-[#111827]">Dashboard</h1>
        <p className="text-xs text-[#6B7280]">Overview of AI generation activity</p>
      </header>

      {settingsQ.isLoading ? (
        <div className="flex items-center gap-2 text-sm text-[#6B7280]">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading settings…
        </div>
      ) : (
        <StatGrid
          enabled={settingsQ.data?.enabled !== false}
          readyCount={readyCount}
          failedCount={failedCount}
          connectionOk={settingsQ.data?.last_connection_ok}
        />
      )}

      {perms.canViewJobs ? (
        <section className="rounded-xl border border-border bg-white p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#111827]">Recent jobs</h2>
            <Button asChild variant="outline" size="sm">
              <Link to="/ai/library">View library</Link>
            </Button>
          </div>
          {jobsQ.isLoading ? (
            <p className="text-xs text-[#6B7280]">Loading jobs…</p>
          ) : !jobsQ.data?.length ? (
            <p className="text-xs text-[#6B7280]">No generations yet. Open Studio to create one.</p>
          ) : (
            <ul className="divide-y divide-border">
              {jobsQ.data.map((job) => (
                <li key={job.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                  <span className="truncate font-mono text-[#6B7280]">{job.id.slice(0, 8)}…</span>
                  <AIGenerationStatus status={job.status} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {perms.canGenerate ? (
        <Button asChild>
          <Link to="/ai/studio">Open Studio</Link>
        </Button>
      ) : null}
    </div>
  )
}

function StatGrid({
  enabled,
  readyCount,
  failedCount,
  connectionOk,
}: {
  enabled: boolean
  readyCount: number
  failedCount: number
  connectionOk: boolean | null | undefined
}) {
  const cards = [
    { label: 'Service', value: enabled ? 'Enabled' : 'Disabled' },
    { label: 'Awaiting review', value: String(readyCount) },
    { label: 'Failed (recent)', value: String(failedCount) },
    {
      label: 'Gemini',
      value: connectionOk == null ? 'Not tested' : connectionOk ? 'Connected' : 'Issue',
    },
  ]

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((c) => (
        <div key={c.label} className="rounded-xl border border-border bg-white p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#9CA3AF]">
            {c.label}
          </p>
          <p className="mt-1 text-sm font-bold text-primary">{c.value}</p>
        </div>
      ))}
    </div>
  )
}