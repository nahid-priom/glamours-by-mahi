import { useQuery } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useAuth } from '@/features/auth/auth-session'
import { aiService } from '../services/ai.service'
import { useAIPermissions } from '../hooks/use-ai-permissions'

export function AITrainingPage() {
  const { profile } = useAuth()
  const orgId = profile?.organization_id ?? ''
  const perms = useAIPermissions()

  const promptsQ = useQuery({
    queryKey: ['ai', 'prompts', orgId],
    queryFn: () => aiService.listCategoryPrompts(orgId),
    enabled: Boolean(orgId) && perms.canManagePrompts,
  })

  if (!perms.canManagePrompts) {
    return <p className="text-sm text-[#6B7280]">Prompt management requires ai.manage_prompts.</p>
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-lg font-bold text-[#111827]">Training</h1>
        <p className="text-xs text-[#6B7280]">Per-category prompt templates and strategies</p>
      </header>

      {promptsQ.isLoading ? (
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      ) : !promptsQ.data?.length ? (
        <p className="rounded-xl border border-dashed border-border bg-white p-6 text-center text-xs text-[#6B7280]">
          No category prompts configured yet. Add rows in ai_category_prompts or seed defaults.
        </p>
      ) : (
        <ul className="space-y-2">
          {promptsQ.data.map((row) => (
            <li key={row.id} className="rounded-xl border border-border bg-white p-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-primary">{row.strategy}</span>
                <span className="text-[#6B7280]">v{row.version}</span>
                {!row.is_active ? (
                  <span className="text-[#9CA3AF]">inactive</span>
                ) : null}
              </div>
              <p className="mt-2 line-clamp-3 text-[#4B5563]">{row.prompt}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}