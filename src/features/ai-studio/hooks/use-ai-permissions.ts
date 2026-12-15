import { useMemo } from 'react'
import { useAuth } from '@/features/auth/auth-session'
import type { Permission } from '@/lib/permissions'

const AI_KEYS = [
  'ai.access',
  'ai.generate',
  'ai.view_own',
  'ai.view_all',
  'ai.approve',
  'ai.publish',
  'ai.manage_prompts',
  'ai.manage_models',
  'ai.manage_settings',
  'ai.view_usage',
] as const satisfies readonly Permission[]

export type AIPermissionKey = (typeof AI_KEYS)[number]

export function useAIPermissions() {
  const { can } = useAuth()

  return useMemo(
    () => ({
      canAccess: can('ai.access'),
      canGenerate: can('ai.generate'),
      canViewOwn: can('ai.view_own'),
      canViewAll: can('ai.view_all'),
      canViewJobs: can(['ai.view_own', 'ai.view_all']),
      canApprove: can('ai.approve'),
      canPublish: can('ai.publish'),
      canManagePrompts: can('ai.manage_prompts'),
      canManageModels: can('ai.manage_models'),
      canManageSettings: can('ai.manage_settings'),
      canViewUsage: can('ai.view_usage'),
      can: (key: AIPermissionKey) => can(key),
    }),
    [can],
  )
}