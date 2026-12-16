import type { OrderStatus } from '@/lib/constants'
import { normalizeBdPhone } from '@/lib/phone-utils'
import { getPublicEnvConfig } from '@/lib/env/config'
import { storefrontSupabase } from '@/lib/supabase/client'
import { cartService } from '../cart.service'
import type {
  AccountOrder,
  AccountOrderFilters,
  AccountSession,
  AccountStats,
  LookupAuthResult,
  SavedAddress,
  AddressLabel,
} from './account.types'

type UntypedRpc = (
  fn: string,
  args?: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error: { message: string } | null }>

const untypedRpc = storefrontSupabase.rpc.bind(storefrontSupabase) as unknown as UntypedRpc

const PENDING_STATUSES = new Set(['new', 'draft', 'pending'])
const PROCESSING_STATUSES = new Set([
  'confirmed',
  'packed',
  'courier booked',
  'shipped',
  'processing',
  'in_progress',
])
const COMPLETED_STATUSES = new Set(['completed', 'delivered'])
const CANCELLED_STATUSES = new Set(['cancelled', 'voided', 'returned'])

function mapAccount(row: Record<string, unknown> | null): AccountSession | null {
  if (!row) return null
  return {
    authUserId: String(row.auth_user_id),
    customerId: (row.customer_id as string | null) ?? null,
    customerCode: (row.customer_code as string | null) ?? null,
    linkStatus: (row.link_status as AccountSession['linkStatus']) ?? 'new',
    provisioningStatus: (row.provisioning_status as AccountSession['provisioningStatus']) ?? 'complete',
    identityConflict: Boolean(row.identity_conflict),
    historicalOrdersVisible: Boolean(row.historical_orders_visible),
    name: String(row.display_name ?? 'Customer'),
    phone: String(row.phone ?? ''),
    email: String(row.email ?? ''),
    address: (row.address as string | undefined) ?? undefined,
    district: (row.district as string | undefined) ?? undefined,
  }
}

export async function lookupAuthAccount(identifier: string): Promise<LookupAuthResult> {
  const { data, error } = await untypedRpc('storefront_lookup_auth_account', {
    p_identifier: identifier.trim(),
  })
  if (error) throw error
  const row = data as LookupAuthResult
  return {
    has_account: Boolean(row?.has_account),
    identifier_kind: row?.identifier_kind === 'email' ? 'email' : 'phone',
  }
}

export async function resolveLoginEmail(identifier: string): Promise<string> {
  const { data, error } = await untypedRpc('resolve_customer_login_email', {
    p_identifier: identifier.trim(),
  })
  if (error) throw error
  if (!data || typeof data !== 'string') {
    throw new Error('No website account found for this identifier')
  }
  return data
}

export async function loginWithPassword(identifier: string, password: string): Promise<AccountSession> {
  const email = await resolveLoginEmail(identifier)
  const { error } = await storefrontSupabase.auth.signInWithPassword({ email, password })
  if (error) throw error
  const account = await fetchMyAccount()
  if (!account) throw new Error('Website account profile not found')
  if (account.provisioningStatus === 'incomplete') {
    await resumeProvisioning(account)
  }
  await mergeGuestWishlist()
  return (await fetchMyAccount()) ?? account
}

export async function registerStorefrontAccount(input: {
  username: string
  phone: string
  email: string
  password: string
}): Promise<void> {
  const phone = normalizeBdPhone(input.phone)
  if (!phone) throw new Error('Valid Bangladesh phone number is required')
  if (input.password.length < 6) throw new Error('Password must be at least 6 characters')

  const { supabaseUrl, supabasePublishableKey } = getPublicEnvConfig()
  const res = await fetch(`${supabaseUrl}/functions/v1/storefront-register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${supabasePublishableKey}`,
      apikey: supabasePublishableKey,
    },
    body: JSON.stringify({
      username: input.username.trim(),
      phone,
      email: input.email.trim().toLowerCase(),
      password: input.password,
    }),
  })

  const body = (await res.json().catch(() => ({}))) as {
    error?: string
    ok?: boolean
    provisioning_status?: string
  }

  if (!res.ok) {
    throw new Error(body.error || 'Registration failed')
  }

  const { error } = await storefrontSupabase.auth.signInWithPassword({
    email: input.email.trim().toLowerCase(),
    password: input.password,
  })
  if (error) throw error

  if (body.provisioning_status === 'incomplete') {
    const session = await fetchMyAccount()
    if (session) await resumeProvisioning(session)
  }

  await mergeGuestWishlist()
}

export async function resumeMyProvisioning(): Promise<AccountSession | null> {
  const { data, error } = await untypedRpc('resume_my_storefront_provisioning')
  if (error) throw error
  return mapAccount(data as Record<string, unknown> | null)
}

async function resumeProvisioning(_session: AccountSession): Promise<void> {
  await resumeMyProvisioning()
}

export async function fetchMyAccount(): Promise<AccountSession | null> {
  const { data: auth } = await storefrontSupabase.auth.getSession()
  if (!auth.session) return null

  const { data, error } = await untypedRpc('get_my_storefront_account')
  if (error) throw error
  return mapAccount(data as Record<string, unknown> | null)
}

export async function logoutAccount(): Promise<void> {
  await storefrontSupabase.auth.signOut({ scope: 'local' })
}

export async function syncProfile(input: {
  name: string
  district?: string
  address?: string
}): Promise<AccountSession> {
  const { data, error } = await untypedRpc('update_my_storefront_profile', {
    payload: {
      display_name: input.name,
      district: input.district,
      address: input.address,
    },
  })
  if (error) throw error
  const mapped = mapAccount(data as Record<string, unknown> | null)
  if (!mapped) throw new Error('Profile update failed')
  return mapped
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  if (newPassword.length < 6) throw new Error('Password must be at least 6 characters')
  const account = await fetchMyAccount()
  if (!account?.email) throw new Error('Not authenticated')

  const { error: reauthError } = await storefrontSupabase.auth.signInWithPassword({
    email: account.email,
    password: currentPassword,
  })
  if (reauthError) throw new Error('Current password is incorrect')

  const { error } = await storefrontSupabase.auth.updateUser({ password: newPassword })
  if (error) throw error
}

export async function getMyOrders(filters?: AccountOrderFilters): Promise<AccountOrder[]> {
  const { data, error } = await untypedRpc('get_my_storefront_orders')
  if (error) throw error

  const rows = (data as Array<Record<string, unknown>> | null) ?? []
  let result: AccountOrder[] = rows.map((row) => {
    const itemsRaw = (row.items as Array<Record<string, unknown>> | null) ?? []
    return {
      id: String(row.id),
      invoiceNo: String(row.invoice_no ?? ''),
      status: String(row.status ?? ''),
      fulfilmentStatus: (row.fulfilment_status as string | null) ?? null,
      paymentStatus: (row.payment_status as string | null) ?? null,
      grandTotal: Number(row.grand_total ?? 0),
      dueTotal: Number(row.due_total ?? 0),
      discount: Number(row.discount ?? 0),
      shipping: Number(row.shipping ?? 0),
      deliveryAddress: (row.delivery_address as string | null) ?? null,
      deliveryDistrict: (row.delivery_district as string | null) ?? null,
      createdAt: String(row.created_at ?? new Date().toISOString()),
      completedAt: (row.completed_at as string | null) ?? null,
      items: itemsRaw.map((it) => ({
        saleItemId: String(it.sale_item_id ?? ''),
        variantId: String(it.variant_id ?? ''),
        qty: Number(it.qty ?? 0),
        unitPrice: Number(it.unit_price ?? 0),
        lineTotal: Number(it.line_total ?? 0),
        productName: String(it.product_name ?? 'Product'),
        imageUrl: (it.image_url as string | null) ?? null,
      })),
    }
  })

  if (filters?.search?.trim()) {
    const q = filters.search.trim().toLowerCase()
    result = result.filter(
      (o) =>
        o.invoiceNo.toLowerCase().includes(q) ||
        o.items.some((i) => i.productName.toLowerCase().includes(q)),
    )
  }

  if (filters?.status && filters.status !== 'all') {
    result = result.filter((o) => mapUiStatus(o) === filters.status)
  }

  return result
}

export function mapUiStatus(order: AccountOrder): OrderStatus {
  const s = `${order.fulfilmentStatus ?? ''} ${order.status}`.toLowerCase()
  if (CANCELLED_STATUSES.has(order.status.toLowerCase()) || s.includes('return')) return 'Returned'
  if (s.includes('cancel') || s.includes('void')) return 'Cancelled'
  if (COMPLETED_STATUSES.has(order.status.toLowerCase()) || s.includes('deliver')) return 'Delivered'
  if (s.includes('ship')) return 'Shipped'
  if (s.includes('courier')) return 'Courier Booked'
  if (s.includes('pack')) return 'Packed'
  if (s.includes('confirm')) return 'Confirmed'
  return 'New'
}

export function computeStats(orders: AccountOrder[], wishlistCount: number): AccountStats {
  let pending = 0
  let processing = 0
  let completed = 0
  let cancelled = 0

  for (const order of orders) {
    const status = order.status.toLowerCase()
    const fulfilment = (order.fulfilmentStatus ?? '').toLowerCase()
    const combined = `${status} ${fulfilment}`
    if (CANCELLED_STATUSES.has(status) || combined.includes('cancel') || combined.includes('return')) {
      cancelled += 1
    } else if (COMPLETED_STATUSES.has(status) || combined.includes('deliver')) {
      completed += 1
    } else if (PENDING_STATUSES.has(status) || PENDING_STATUSES.has(fulfilment) || fulfilment === '') {
      pending += 1
    } else if (
      PROCESSING_STATUSES.has(status) ||
      PROCESSING_STATUSES.has(fulfilment) ||
      [...PROCESSING_STATUSES].some((x) => combined.includes(x))
    ) {
      processing += 1
    } else {
      pending += 1
    }
  }

  const totalSpent = orders
    .filter((o) => COMPLETED_STATUSES.has(o.status.toLowerCase()))
    .reduce((sum, o) => sum + o.grandTotal, 0)

  return {
    totalOrders: orders.length,
    pending,
    processing,
    completed,
    cancelled,
    delivered: completed,
    inProgress: pending + processing,
    returned: cancelled,
    totalSpent,
    wishlistCount,
  }
}

/** Guest checkout prefill helpers — local only, not auth. */
const GUEST_PREFILL_KEY = 'oms_guest_checkout_prefill'

export function getGuestPrefill(): Partial<AccountSession> | null {
  try {
    const raw = localStorage.getItem(GUEST_PREFILL_KEY)
    return raw ? (JSON.parse(raw) as Partial<AccountSession>) : null
  } catch {
    return null
  }
}

export function saveGuestPrefill(session: {
  phone: string
  name: string
  email?: string
  address?: string
  district?: string
  delivery_area?: string
}): void {
  localStorage.setItem(GUEST_PREFILL_KEY, JSON.stringify(session))
}

function mapAddresses(data: unknown): SavedAddress[] {
  const rows = (data as Array<Record<string, unknown>> | null) ?? []
  return rows.map((row) => ({
    id: String(row.id),
    fullName: String(row.fullName ?? row.full_name ?? ''),
    phone: String(row.phone ?? ''),
    district: String(row.district ?? ''),
    area: String(row.area ?? ''),
    address: String(row.address ?? ''),
    label: (row.label as AddressLabel) ?? 'Other',
    isDefault: Boolean(row.isDefault ?? row.is_default),
  }))
}

export async function listAddresses(): Promise<SavedAddress[]> {
  const { data, error } = await untypedRpc('list_my_storefront_addresses')
  if (error) throw error
  return mapAddresses(data)
}

export async function addAddress(input: Omit<SavedAddress, 'id'>): Promise<SavedAddress[]> {
  const { data, error } = await untypedRpc('upsert_my_storefront_address', {
    payload: {
      fullName: input.fullName,
      phone: input.phone,
      district: input.district,
      area: input.area,
      address: input.address,
      label: input.label,
      isDefault: input.isDefault,
    },
  })
  if (error) throw error
  return mapAddresses(data)
}

export async function updateAddress(
  id: string,
  input: Partial<SavedAddress>,
): Promise<SavedAddress[]> {
  const { data, error } = await untypedRpc('upsert_my_storefront_address', {
    payload: {
      id,
      fullName: input.fullName,
      phone: input.phone,
      district: input.district,
      area: input.area,
      address: input.address,
      label: input.label,
      isDefault: input.isDefault,
    },
  })
  if (error) throw error
  return mapAddresses(data)
}

export async function deleteAddress(id: string): Promise<SavedAddress[]> {
  const { data, error } = await untypedRpc('delete_my_storefront_address', { p_id: id })
  if (error) throw error
  return mapAddresses(data)
}

export async function getDefaultAddress(): Promise<SavedAddress | null> {
  const list = await listAddresses()
  return list.find((a) => a.isDefault) ?? list[0] ?? null
}

export async function fetchWishlistProductIds(): Promise<string[]> {
  const { data, error } = await untypedRpc('list_my_wishlist_product_ids')
  if (error) throw error
  if (Array.isArray(data)) return data.map(String).filter(Boolean)
  // Some PostgREST paths wrap scalar/array oddly
  if (data && typeof data === 'object' && Array.isArray((data as { ids?: unknown }).ids)) {
    return ((data as { ids: unknown[] }).ids).map(String).filter(Boolean)
  }
  return []
}

export async function addWishlistProduct(productId: string): Promise<void> {
  const { error } = await untypedRpc('add_my_wishlist_product', { p_product_id: productId })
  if (error) throw error
}

export async function removeWishlistProduct(productId: string): Promise<void> {
  const { error } = await untypedRpc('remove_my_wishlist_product', { p_product_id: productId })
  if (error) throw error
}

async function mergeGuestWishlist(): Promise<void> {
  const guest = cartService.getWishlist()
  if (guest.length === 0) return
  for (const item of guest) {
    try {
      await addWishlistProduct(item.productId)
    } catch {
      /* ignore merge conflicts */
    }
  }
}

export function profileCompletion(session: AccountSession | null): number {
  if (!session) return 0
  const fields = [session.name, session.phone, session.email, session.district, session.address]
  const filled = fields.filter((f) => f && String(f).trim().length > 0).length
  return Math.round((filled / fields.length) * 100)
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')
}

/** @deprecated Legacy phone-only guest login removed. */
export async function loginByPhone(_phone: string): Promise<AccountSession> {
  throw new Error('Guest phone login is no longer supported. Please register or sign in.')
}

export function getSession(): AccountSession | null {
  return null
}

export function saveSession(_session: AccountSession): void {
  /* no-op: auth session is Supabase-managed */
}

export function clearSession(): void {
  /* no-op */
}
