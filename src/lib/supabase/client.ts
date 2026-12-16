import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import { getPublicEnvConfig } from '@/lib/env/config'

const { supabaseUrl, supabasePublishableKey: supabaseKey } = getPublicEnvConfig()

/**
 * Isolated auth storage so Website Customer and ERP/POS Staff sessions
 * can coexist in the same browser without overwriting each other.
 */
export const STAFF_AUTH_STORAGE_KEY = 'ggbm-erp-auth'
export const CUSTOMER_AUTH_STORAGE_KEY = 'ggbm-customer-auth'

const browserStorage = typeof window !== 'undefined' ? window.localStorage : undefined

/** ERP / POS / Admin — staff Auth session only. */
export const supabase: SupabaseClient<Database> = createClient<Database>(
  supabaseUrl,
  supabaseKey,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storage: browserStorage,
      storageKey: STAFF_AUTH_STORAGE_KEY,
      flowType: 'pkce',
    },
  },
)

/**
 * E-commerce storefront + customer account Auth session.
 * Public catalog/RPC calls use this client (anon when logged out).
 */
export const storefrontSupabase: SupabaseClient<Database> = createClient<Database>(
  supabaseUrl,
  supabaseKey,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      // Avoid fighting staff client over OAuth/recovery URL hashes.
      detectSessionInUrl: false,
      storage: browserStorage,
      storageKey: CUSTOMER_AUTH_STORAGE_KEY,
      flowType: 'pkce',
    },
  },
)

export type TypedSupabaseClient = typeof supabase
