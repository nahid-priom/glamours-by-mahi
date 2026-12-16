import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase/client'
import { hasPermission, type Permission } from '@/lib/permissions'

export interface AuthProfile {
  id: string
  organization_id: string
  full_name: string
  email: string | null
  phone: string | null
  role_id: string | null
  default_branch_id: string | null
  is_active: boolean
  role_name: string | null
}

interface AuthContextValue {
  session: Session | null
  user: User | null
  profile: AuthProfile | null
  permissions: string[]
  branchIds: string[]
  /**
   * Selected Amar branch scope for filters/reports/POS.
   * Prefer a concrete HQ / Showroom UUID. Legacy `__ALL__` may still read as
   * `null` until BranchSwitcher coerces to Head Office.
   */
  activeBranchId: string | null
  /**
   * Branch required for posting (POS, transfers, etc.).
   * Falls back to profile.default_branch_id (then HQ) when unset.
   */
  operationalBranchId: string | null
  setActiveBranchId: (id: string | null) => void
  loading: boolean
  can: (permission: Permission | Permission[]) => boolean
  signIn: (identifier: string, password: string) => Promise<void>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

const BRANCH_KEY = 'glamourous_active_branch'
/** Persisted when user selects All Branches so reload does not re-apply default. */
const BRANCH_ALL_SENTINEL = '__ALL__'

function readStoredBranchSelection(): string | null | undefined {
  try {
    const raw = localStorage.getItem(BRANCH_KEY)
    if (raw === null) return undefined // unset → apply default on login
    if (raw === BRANCH_ALL_SENTINEL) return null // explicit all
    return raw
  } catch {
    return undefined
  }
}

async function loadProfileBundle(userId: string) {
  const { data: profile, error } = await supabase
    .from('profiles')
    .select(
      'id, organization_id, full_name, email, phone, role_id, default_branch_id, is_active',
    )
    .eq('id', userId)
    .is('deleted_at', null)
    .maybeSingle()

  if (error) throw error
  if (!profile) {
    return { profile: null as AuthProfile | null, permissions: [] as string[], branchIds: [] as string[] }
  }

  let roleName: string | null = null
  let permissions: string[] = []

  if (profile.role_id) {
    const { data: role } = await supabase
      .from('roles')
      .select('name')
      .eq('id', profile.role_id)
      .is('deleted_at', null)
      .maybeSingle()
    roleName = role?.name ?? null

    const { data: rolePerms } = await supabase
      .from('role_permissions')
      .select('permission_id')
      .eq('role_id', profile.role_id)
      .is('deleted_at', null)

    const permissionIds = rolePerms?.map((rp) => rp.permission_id).filter(Boolean) ?? []
    if (permissionIds.length) {
      const { data: perms } = await supabase.from('permissions').select('key').in('id', permissionIds)
      permissions = perms?.map((p) => p.key).filter(Boolean) ?? []
    }

    if (roleName === 'Super Admin' || roleName === 'Owner') {
      permissions = ['*', ...permissions]
    }
  }

  const { data: branchAccess } = await supabase
    .from('user_branch_access')
    .select('branch_id')
    .eq('user_id', userId)
    .is('deleted_at', null)

  const branchIds = branchAccess?.map((b) => b.branch_id) ?? []

  const authProfile: AuthProfile = {
    id: profile.id,
    organization_id: profile.organization_id,
    full_name: profile.full_name,
    email: profile.email,
    phone: profile.phone,
    role_id: profile.role_id,
    default_branch_id: profile.default_branch_id,
    is_active: profile.is_active,
    role_name: roleName,
  }

  return { profile: authProfile, permissions, branchIds }
}

export function AuthSessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<AuthProfile | null>(null)
  const [permissions, setPermissions] = useState<string[]>([])
  const [branchIds, setBranchIds] = useState<string[]>([])
  const [activeBranchId, setActiveBranchIdState] = useState<string | null>(() => {
    const stored = readStoredBranchSelection()
    return stored === undefined ? null : stored
  })
  const [branchSelectionReady, setBranchSelectionReady] = useState(
    () => readStoredBranchSelection() !== undefined,
  )
  const [loading, setLoading] = useState(true)

  const applyUser = useCallback(async (user: User | null) => {
    if (!user) {
      setProfile(null)
      setPermissions([])
      setBranchIds([])
      return
    }
    const bundle = await loadProfileBundle(user.id)
    setProfile(bundle.profile)
    setPermissions(bundle.permissions)
    setBranchIds(bundle.branchIds)
    const stored = readStoredBranchSelection()
    if (stored === undefined && bundle.profile?.default_branch_id) {
      setActiveBranchIdState(bundle.profile.default_branch_id)
      try {
        localStorage.setItem(BRANCH_KEY, bundle.profile.default_branch_id)
      } catch {
        /* ignore */
      }
      setBranchSelectionReady(true)
    } else {
      setBranchSelectionReady(true)
    }
  }, [])

  const refreshProfile = useCallback(async () => {
    const { data } = await supabase.auth.getUser()
    await applyUser(data.user ?? null)
  }, [applyUser])

  useEffect(() => {
    let mounted = true

    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return
      setSession(data.session)
      try {
        await applyUser(data.session?.user ?? null)
      } finally {
        if (mounted) setLoading(false)
      }
    })

    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      void applyUser(next?.user ?? null)
    })

    return () => {
      mounted = false
      sub.subscription.unsubscribe()
    }
  }, [applyUser])

  const setActiveBranchId = useCallback((id: string | null) => {
    setActiveBranchIdState(id)
    setBranchSelectionReady(true)
    try {
      if (id) localStorage.setItem(BRANCH_KEY, id)
      else localStorage.setItem(BRANCH_KEY, BRANCH_ALL_SENTINEL)
    } catch {
      /* ignore */
    }
  }, [])

  const can = useCallback(
    (permission: Permission | Permission[]) => hasPermission(permissions, permission),
    [permissions],
  )

  const signIn = useCallback(async (identifier: string, password: string) => {
    const raw = identifier.trim()
    let email = raw
    if (!raw.includes('@')) {
      type UntypedRpc = (
        fn: string,
        args?: object,
      ) => Promise<{ data: unknown; error: { message: string } | null }>
      const rpc = supabase.rpc.bind(supabase) as unknown as UntypedRpc
      const { data, error: resolveErr } = await rpc('resolve_staff_login_email', {
        p_identifier: raw,
      })
      if (resolveErr) throw new Error('Invalid username/email or password')
      if (!data || typeof data !== 'string') {
        throw new Error('Invalid username/email or password')
      }
      email = data
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw new Error('Invalid username/email or password')
  }, [])

  const queryClient = useQueryClient()
  const signOut = useCallback(async () => {
    // Local scope only — do not revoke the independent website customer session.
    await supabase.auth.signOut({ scope: 'local' })
    setProfile(null)
    setPermissions([])
    setBranchIds([])
    // Clear ERP/admin private cache; preserve storefront + customer account queries.
    queryClient.removeQueries({
      predicate: (query) => {
        const root = String(query.queryKey[0] ?? '')
        return root !== 'storefront' && root !== 'account'
      },
    })
  }, [queryClient])

  const value = useMemo<AuthContextValue>(
    () => {
      // Until first hydrate, avoid flashing org-wide; prefer stored or default for ops only.
      const selected =
        branchSelectionReady || activeBranchId
          ? activeBranchId
          : (profile?.default_branch_id ?? null)
      return {
        session,
        user: session?.user ?? null,
        profile,
        permissions,
        branchIds,
        activeBranchId: selected,
        operationalBranchId: selected ?? profile?.default_branch_id ?? null,
        setActiveBranchId,
        loading,
        can,
        signIn,
        signOut,
        refreshProfile,
      }
    },
    [
      session,
      profile,
      permissions,
      branchIds,
      activeBranchId,
      branchSelectionReady,
      setActiveBranchId,
      loading,
      can,
      signIn,
      signOut,
      refreshProfile,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthSessionProvider')
  return ctx
}

/** Test-only provider: inject auth state without Supabase session bootstrap. */
export function AuthTestProvider({
  value,
  children,
}: {
  value: Partial<AuthContextValue>
  children: ReactNode
}) {
  const merged = useMemo<AuthContextValue>(
    () => ({
      session: null,
      user: null,
      profile: null,
      permissions: [],
      branchIds: [],
      activeBranchId: null,
      operationalBranchId: null,
      setActiveBranchId: () => undefined,
      loading: false,
      signIn: async () => undefined,
      signOut: async () => undefined,
      refreshProfile: async () => undefined,
      ...value,
      can:
        value.can ??
        ((permission) => hasPermission(value.permissions ?? [], permission)),
    }),
    [value],
  )
  return <AuthContext.Provider value={merged}>{children}</AuthContext.Provider>
}
