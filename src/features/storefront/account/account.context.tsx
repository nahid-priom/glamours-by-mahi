import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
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

  const mountedRef = useRef(false)
  /** Bumped when the signed-in identity changes; results from older generations are dropped. */
  const authGenerationRef = useRef(0)
  /** Last user id seen in an auth event (`undefined` = none seen yet). */
  const lastAuthUserIdRef = useRef<string | null | undefined>(undefined)
  const inflightRef = useRef<{ generation: number; promise: Promise<void> } | null>(null)
  /** An auth event arrived while a refresh for the same identity was already running. */
  const rerunRequestedRef = useRef(false)
  const deferredTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const loadAccount = useCallback(
    async (generation: number) => {
      const isCurrent = () => mountedRef.current && authGenerationRef.current === generation
      try {
        let next = await fetchMyAccount()
        if (!isCurrent()) return
        if (next?.provisioningStatus === 'incomplete') {
          await resumeMyProvisioningSafe()
          if (!isCurrent()) return
          next = await fetchMyAccount()
          if (!isCurrent()) return
        }
        setSession(next)
        setIsLoading(false)
        if (next) {
          queryClient.invalidateQueries({ queryKey: ['account', 'wishlist-ids'] })
          // CartProvider listens to auth and syncs account wishlist ↔ local mirror
        }
      } catch {
        if (isCurrent()) {
          setSession(null)
          setIsLoading(false)
        }
      }
    },
    [queryClient],
  )

  /**
   * Loads the account for the current auth identity. Concurrent callers share one
   * in-flight request; a result that arrives after logout / identity change is ignored.
   */
  const refresh = useCallback((): Promise<void> => {
    const generation = authGenerationRef.current
    const inflight = inflightRef.current
    if (inflight && inflight.generation === generation) return inflight.promise

    rerunRequestedRef.current = false
    const promise: Promise<void> = loadAccount(generation).finally(() => {
      if (inflightRef.current?.promise !== promise) return
      inflightRef.current = null
      if (
        rerunRequestedRef.current &&
        mountedRef.current &&
        authGenerationRef.current === generation
      ) {
        rerunRequestedRef.current = false
        void refresh()
      }
    })
    inflightRef.current = { generation, promise }
    return promise
  }, [loadAccount])

  useEffect(() => {
    mountedRef.current = true

    const cancelDeferredRefresh = () => {
      if (deferredTimerRef.current !== null) {
        clearTimeout(deferredTimerRef.current)
        deferredTimerRef.current = null
      }
    }

    /**
     * Run the account refresh outside the Supabase auth callback. supabase-js awaits
     * onAuthStateChange callbacks while it is still initializing / refreshing the token;
     * calling Supabase from inside the callback waits on that same initialization
     * (getSession → initializePromise) and deadlocks every storefront request.
     */
    const scheduleRefresh = () => {
      if (inflightRef.current?.generation === authGenerationRef.current) {
        // Same identity already loading — re-run once afterwards for fresh data.
        rerunRequestedRef.current = true
        return
      }
      cancelDeferredRefresh()
      deferredTimerRef.current = setTimeout(() => {
        deferredTimerRef.current = null
        if (mountedRef.current) void refresh()
      }, 0)
    }

    // isLoading is cleared by the first refresh whose result is applied (or by SIGNED_OUT),
    // so a result dropped after an identity change cannot end the loading state early.
    setIsLoading(true)
    void refresh()

    // Must stay synchronous: never await Supabase work in here (see scheduleRefresh).
    const { data: sub } = storefrontSupabase.auth.onAuthStateChange((event, authSession) => {
      if (event === 'SIGNED_OUT') {
        authGenerationRef.current += 1
        lastAuthUserIdRef.current = null
        rerunRequestedRef.current = false
        cancelDeferredRefresh()
        setSession(null)
        setIsLoading(false)
        queryClient.removeQueries({ queryKey: ['account'] })
        return
      }
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        const userId = authSession?.user?.id ?? null
        if (userId !== lastAuthUserIdRef.current) {
          // Different identity: drop any in-flight result that belongs to the previous one.
          authGenerationRef.current += 1
          lastAuthUserIdRef.current = userId
        }
        scheduleRefresh()
      }
    })

    return () => {
      mountedRef.current = false
      cancelDeferredRefresh()
      rerunRequestedRef.current = false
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
