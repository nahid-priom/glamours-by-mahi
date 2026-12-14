import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useAuth } from '@/features/auth/auth-session'
import { Button } from '@/components/ui/button'
import { aiService } from '../services/ai.service'
import { useAIPermissions } from '../hooks/use-ai-permissions'
import type { AIGenerationMode } from '../types'

export function AISettingsPage() {
  const { profile } = useAuth()
  const orgId = profile?.organization_id ?? ''
  const perms = useAIPermissions()
  const qc = useQueryClient()

  const settingsQ = useQuery({
    queryKey: ['ai', 'settings', orgId],
    queryFn: () => aiService.getOrCreateSettings(),
    enabled: Boolean(orgId) && perms.canManageSettings,
  })

  const [enabled, setEnabled] = useState(true)
  const [approvalRequired, setApprovalRequired] = useState(true)
  const [generationMode, setGenerationMode] = useState<AIGenerationMode>('manual')
  const [brandInstructions, setBrandInstructions] = useState('')
  const [dailyOrgLimit, setDailyOrgLimit] = useState('100')
  const [dailyUserLimit, setDailyUserLimit] = useState('20')

  useEffect(() => {
    const s = settingsQ.data
    if (!s) return
    setEnabled(s.enabled)
    setApprovalRequired(s.approval_required)
    setGenerationMode(s.generation_mode)
    setBrandInstructions(s.brand_instructions ?? '')
    setDailyOrgLimit(String(s.daily_org_limit))
    setDailyUserLimit(String(s.daily_user_limit))
  }, [settingsQ.data])

  const save = useMutation({
    mutationFn: () =>
      aiService.updateSettings(settingsQ.data!.id, {
        enabled,
        approval_required: approvalRequired,
        generation_mode: generationMode,
        brand_instructions: brandInstructions.trim() || null,
        daily_org_limit: Number(dailyOrgLimit) || 100,
        daily_user_limit: Number(dailyUserLimit) || 20,
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['ai', 'settings', orgId] }),
  })

  const test = useMutation({
    mutationFn: () => aiService.testConnection({ mode: 'text' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['ai', 'settings', orgId] }),
  })

  if (!perms.canManageSettings) {
    return <p className="text-sm text-[#6B7280]">Settings require ai.manage_settings.</p>
  }

  if (settingsQ.isLoading) {
    return <Loader2 className="h-5 w-5 animate-spin text-primary" />
  }

  const s = settingsQ.data

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-lg font-bold text-[#111827]">Settings</h1>
        <p className="text-xs text-[#6B7280]">Organization AI Studio configuration</p>
      </header>

      <form
        className="space-y-4 rounded-xl border border-border bg-white p-4"
        onSubmit={(e) => {
          e.preventDefault()
          save.mutate()
        }}
      >
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(ev) => setEnabled(ev.target.checked)}
          />
          Enable AI generation
        </label>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={approvalRequired}
            onChange={(ev) => setApprovalRequired(ev.target.checked)}
          />
          Require approval before publish
        </label>

        <label className="block text-xs font-medium text-[#374151]">
          Generation mode
          <select
            className="mt-1 w-full rounded-lg border border-border px-2 py-1.5 text-sm"
            value={generationMode}
            onChange={(ev) => setGenerationMode(ev.target.value as AIGenerationMode)}
          >
            <option value="manual">Manual</option>
            <option value="smart_auto">Smart auto</option>
          </select>
        </label>

        <label className="block text-xs font-medium text-[#374151]">
          Brand instructions
          <textarea
            className="mt-1 min-h-[100px] w-full rounded-lg border border-border px-2 py-1.5 text-sm"
            value={brandInstructions}
            onChange={(ev) => setBrandInstructions(ev.target.value)}
            placeholder="Global tone and brand rules prepended to category prompts"
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-medium text-[#374151]">
            Daily org limit
            <input
              type="number"
              min={1}
              className="mt-1 w-full rounded-lg border border-border px-2 py-1.5 text-sm"
              value={dailyOrgLimit}
              onChange={(ev) => setDailyOrgLimit(ev.target.value)}
            />
          </label>
          <label className="block text-xs font-medium text-[#374151]">
            Daily user limit
            <input
              type="number"
              min={1}
              className="mt-1 w-full rounded-lg border border-border px-2 py-1.5 text-sm"
              value={dailyUserLimit}
              onChange={(ev) => setDailyUserLimit(ev.target.value)}
            />
          </label>
        </div>

        {s?.last_connection_at ? (
          <p className="text-[10px] text-[#6B7280]">
            Last connection: {s.last_connection_ok ? 'OK' : 'Failed'} at{' '}
            {new Date(s.last_connection_at).toLocaleString()}
            {s.last_connection_error ? ` — ${s.last_connection_error}` : ''}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save settings'}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={test.isPending}
            onClick={() => test.mutate()}
          >
            {test.isPending ? 'Testing…' : 'Test Gemini connection'}
          </Button>
        </div>

        {test.data ? (
          <p className="text-xs text-[#6B7280]">
            Test {test.data.ok ? 'succeeded' : 'failed'} ({test.data.mode}, {test.data.model})
            {test.data.error ? `: ${test.data.error}` : ''}
          </p>
        ) : null}
        {save.isError ? (
          <p className="text-xs text-[#E11D48]">Could not save settings.</p>
        ) : null}
      </form>
    </div>
  )
}