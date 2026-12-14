import { useQuery } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useAuth } from '@/features/auth/auth-session'
import { aiService } from '../services/ai.service'
import { useAIPermissions } from '../hooks/use-ai-permissions'

export function AIModelsPage() {
  const { profile } = useAuth()
  const orgId = profile?.organization_id ?? ''
  const perms = useAIPermissions()

  const modelsQ = useQuery({
    queryKey: ['ai', 'model-refs', orgId],
    queryFn: () => aiService.listModelReferences(orgId),
    enabled: Boolean(orgId) && perms.canManageModels,
  })

  if (!perms.canManageModels) {
    return <p className="text-sm text-[#6B7280]">Model references require ai.manage_models.</p>
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-lg font-bold text-[#111827]">Model references</h1>
        <p className="text-xs text-[#6B7280]">Reference faces and style tags for fashion prompts</p>
      </header>

      {modelsQ.isLoading ? (
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      ) : !modelsQ.data?.length ? (
        <p className="rounded-xl border border-dashed border-border bg-white p-6 text-center text-xs text-[#6B7280]">
          No model references yet.
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-white">
          {modelsQ.data.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-xs">
              <div>
                <p className="font-semibold text-[#111827]">{m.name}</p>
                <p className="text-[10px] text-[#6B7280]">{m.style_tags.join(', ') || 'No tags'}</p>
              </div>
              <span className="text-[10px] text-[#9CA3AF]">
                {m.is_default ? 'Default' : m.is_active ? 'Active' : 'Inactive'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}