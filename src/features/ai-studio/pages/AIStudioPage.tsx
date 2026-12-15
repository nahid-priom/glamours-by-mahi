import { useAuth } from '@/features/auth/auth-session'
import { AIImageGenerator } from '../components/AIImageGenerator'
import { useAIPermissions } from '../hooks/use-ai-permissions'

export function AIStudioPage() {
  const { profile } = useAuth()
  const orgId = profile?.organization_id ?? ''
  const perms = useAIPermissions()

  if (!perms.canGenerate) {
    return (
      <p className="text-sm text-[#6B7280]">You do not have permission to run AI generation.</p>
    )
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-lg font-bold text-[#111827]">Studio</h1>
        <p className="text-xs text-[#6B7280]">
          Generate catalog-ready images from product uploads in the ERP, or bind a product in the
          product editor for full publish flow.
        </p>
      </header>
      <div className="rounded-xl border border-dashed border-border bg-white p-4">
        <p className="text-xs text-[#6B7280]">
          Open a product in Products → edit cover image to attach source paths automatically. This
          sandbox shows the generator UI without a bound product (publish disabled until linked).
        </p>
        <AIImageGenerator orgId={orgId} strategyLabel="Clean studio" />
      </div>
    </div>
  )
}