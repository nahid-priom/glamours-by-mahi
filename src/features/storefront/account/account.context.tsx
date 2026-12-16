import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { AccountSession } from './account.types'
import {
  fetchMyAccount,
  loginWithPassword,
  logoutAccount,
  registerStorefrontAccount,
  resumeMyProvisioning,
} from './account.service'
import { storefrontSupabase } from '@/lib/supabase/client'

interface AccountContextValue {
  session: AccountSession | null
  isLoading: boolean
  isAuthenticating: boolean
  login: (identifier: string, password: string) => Promise<AccountSession>
  register: (input: {
    username: string
    phone: string
    email: string
    password: string
  }) => Promise<void>
  logout: () => Promise<void>
  updateSession: (session: AccountSession) => void
  refresh: () => Promise<void>
}

const AccountContext = createContext<AccountContextValue | null>(null)

async function resumeMyProvisioningSafe() {
  try {
    await resumeMyProvisioning()
  } catch {
    /* best-effort */
  }
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState<AccountSession | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isAuthenticating, setIsAuthenticating] = useState(false)

  const refresh = useCallback(async () => {
    try {
      let next = await fetchMyAccount()
      if (next?.provisioningStatus === 'incomplete') {
        await resumeMyProvisioningSafe()
        next = await fetchMyAccount()
      }
      setSession(next)
      if (next) {
        queryClient.invalidateQueries({ queryKey: ['account', 'wishlist-ids'] })
        // CartProvider listens to auth and syncs account wishlist ↔ local mirror
      }
    } catch {
      setSession(null)
    }
  }, [queryClient])

  useEffect(() => {
    let mounted = true

    const init = async () => {
      setIsLoading(true)
      try {
        await refresh()
      } finally {
        if (mounted) setIsLoading(false)
      }
    }

    void init()

    const { data: sub } = storefrontSupabase.auth.onAuthStateChange(async (event) => {
      if (event === 'SIGNED_OUT') {
        setSession(null)
        queryClient.removeQueries({ queryKey: ['account'] })
        return
      }
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        await refresh()
      }
    })

    return () => {
      mounted = false
      sub.subscription.unsubscribe()
    }
  }, [queryClient, refresh])

  const login = useCallback(async (identifier: string, password: string) => {
    setIsAuthenticating(true)
    try {
      queryClient.removeQueries({ queryKey: ['account'] })
      const next = await loginWithPassword(identifier, password)
      setSession(next)
      queryClient.invalidateQueries({ queryKey: ['account', 'wishlist-ids'] })
      return next
    } finally {
      setIsAuthenticating(false)
    }
  }, [queryClient])

  const register = useCallback(
    async (input: { username: string; phone: string; email: string; password: string }) => {
      setIsAuthenticating(true)
      try {
        queryClient.removeQueries({ queryKey: ['account'] })
        await registerStorefrontAccount(input)
        await refresh()
      } finally {
        setIsAuthenticating(false)
      }
    },
    [queryClient, refresh],
  )

  const logout = useCallback(async () => {
    await logoutAccount()
    queryClient.removeQueries({ queryKey: ['account'] })
    setSession(null)
  }, [queryClient])

  const updateSession = useCallback((next: AccountSession) => {
    setSession(next)
  }, [])

  const value = useMemo(
    () => ({
      session,
      isLoading,
      isAuthenticating,
      login,
      register,
      logout,
      updateSession,
      refresh,
    }),
    [session, isLoading, isAuthenticating, login, register, logout, updateSession, refresh],
  )

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>
}

export function useAccount() {
  const ctx = useContext(AccountContext)
  if (!ctx) throw new Error('useAccount must be used within AccountProvider')
  return ctx
}
