import { supabase } from '@/lib/supabase/client'
import type { Tables, TablesInsert, TablesUpdate } from '@/types/database'
import type { EntityOption } from '@/components/entity-combobox'

export type Customer = Tables<'customers'>
export type CustomerLedgerRow = Tables<'customer_ledger'>

export type CustomerFilters = {
  search?: string
  status?: string | null
  /** When true, only customers with current_due > 0 */
  dueOnly?: boolean
  page?: number
  pageSize?: number
}

export type CustomerInput = {
  name: string
  phone: string
  email?: string | null
  address?: string | null
  district?: string | null
  barcode?: string | null
  preferred_channel?: string | null
  notes?: string | null
  status?: 'active' | 'blocked' | 'archived'
  branch_id?: string | null
}

function range(page: number, pageSize: number) {
  const from = (page - 1) * pageSize
  return { from, to: from + pageSize - 1 }
}

export async function listCustomers(
  filters: CustomerFilters = {},
): Promise<{ items: Customer[]; total: number }> {
  const page = filters.page ?? 1
  const pageSize = filters.pageSize ?? 50
  const { from, to } = range(page, pageSize)
  const q = filters.search?.trim()

  let builder = supabase
    .from('customers')
    .select('*', { count: 'exact' })
    .is('deleted_at', null)
    .order('name', { ascending: true })
    .range(from, to)

  if (q) {
    builder = builder.or(
      `name.ilike.%${q}%,phone.ilike.%${q}%,email.ilike.%${q}%,district.ilike.%${q}%`,
    )
  }
  if (filters.status) {
    builder = builder.eq('status', filters.status as 'active' | 'blocked' | 'archived')
  }
  if (filters.dueOnly) {
    builder = builder.gt('current_due', 0)
  }

  const { data, error, count } = await builder
  if (error) throw error
  return { items: data ?? [], total: count ?? 0 }
}

export async function searchCustomers(query: string): Promise<EntityOption[]> {
  const q = query.trim()
  let builder = supabase
    .from('customers')
    .select('id, name, phone, current_due')
    .is('deleted_at', null)
    .neq('status', 'archived')
    .order('name', { ascending: true })
    .limit(20)
  if (q) builder = builder.or(`name.ilike.%${q}%,phone.ilike.%${q}%`)
  const { data, error } = await builder
  if (error) throw error
  return (data ?? []).map((c) => ({
    id: c.id,
    label: c.name,
    description: c.phone
      ? `${c.phone} · due ৳${Number(c.current_due).toFixed(0)}`
      : `due ৳${Number(c.current_due).toFixed(0)}`,
  }))
}

export async function getCustomer(id: string): Promise<Customer | null> {
  const { data, error } = await supabase
    .from('customers')
    .select('*')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()
  if (error) throw error
  return data
}

export async function createCustomer(
  organizationId: string,
  input: CustomerInput,
): Promise<Customer> {
  const payload: TablesInsert<'customers'> = {
    organization_id: organizationId,
    name: input.name.trim(),
    phone: input.phone.trim(),
    email: input.email?.trim() || null,
    address: input.address?.trim() || null,
    district: input.district?.trim() || null,
    barcode: input.barcode?.trim() || null,
    preferred_channel: input.preferred_channel?.trim() || null,
    notes: input.notes?.trim() || null,
    status: input.status ?? 'active',
    branch_id: input.branch_id ?? null,
  }
  const { data, error } = await supabase.from('customers').insert(payload).select().single()
  if (error) throw error
  return data
}

export async function updateCustomer(id: string, input: Partial<CustomerInput>): Promise<Customer> {
  const payload: TablesUpdate<'customers'> = {}
  if (input.name !== undefined) payload.name = input.name.trim()
  if (input.phone !== undefined) payload.phone = input.phone.trim()
  if (input.email !== undefined) payload.email = input.email?.trim() || null
  if (input.address !== undefined) payload.address = input.address?.trim() || null
  if (input.district !== undefined) payload.district = input.district?.trim() || null
  if (input.barcode !== undefined) payload.barcode = input.barcode?.trim() || null
  if (input.preferred_channel !== undefined) {
    payload.preferred_channel = input.preferred_channel?.trim() || null
  }
  if (input.notes !== undefined) payload.notes = input.notes?.trim() || null
  if (input.status !== undefined) payload.status = input.status
  if (input.branch_id !== undefined) payload.branch_id = input.branch_id

  const { data, error } = await supabase
    .from('customers')
    .update(payload)
    .eq('id', id)
    .is('deleted_at', null)
    .select()
    .single()
  if (error) throw error
  return data
}

export async function softDeleteCustomer(id: string): Promise<void> {
  const { error } = await supabase
    .from('customers')
    .update({ deleted_at: new Date().toISOString(), status: 'archived' })
    .eq('id', id)
    .is('deleted_at', null)
  if (error) throw error
}

export async function listCustomerLedger(
  customerId: string,
  limit = 100,
): Promise<CustomerLedgerRow[]> {
  const { data, error } = await supabase
    .from('customer_ledger')
    .select('*')
    .eq('customer_id', customerId)
    .is('deleted_at', null)
    .order('occurred_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit)
  if (error) throw error
  return data ?? []
}

/** Collection / payment credits that reduce AR (canonical + at-sale). */
export const CUSTOMER_COLLECTION_ENTRY_TYPES = ['collection', 'sale_payment'] as const

export const CUSTOMER_SALE_ENTRY_TYPES = ['sale_invoice', 'sale_due', 'opening'] as const

/** Collection entries from customer_ledger. */
export async function listCustomerCollections(
  customerId?: string | null,
  limit = 100,
): Promise<CustomerLedgerRow[]> {
  let builder = supabase
    .from('customer_ledger')
    .select('*')
    .is('deleted_at', null)
    .in('entry_type', [...CUSTOMER_COLLECTION_ENTRY_TYPES])
    .gt('credit', 0)
    .order('occurred_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit)
  if (customerId) builder = builder.eq('customer_id', customerId)
  const { data, error } = await builder
  if (error) throw error
  return data ?? []
}

export type CustomerLedgerStatement = {
  customer_id: string
  opening_balance: number
  total_sales: number
  total_collections: number
  total_returns: number
  total_adjustments: number
  closing_due: number
  page: number
  page_size: number
  total_count: number
  lines: Array<{
    id: string
    occurred_at: string
    branch_id: string | null
    entry_type: string
    reference_type: string | null
    reference_id: string | null
    notes: string | null
    due_increase: number
    due_decrease: number
    running_balance: number
  }>
}

export async function getCustomerLedgerStatement(params: {
  customerId: string
  from?: string | null
  to?: string | null
  branchId?: string | null
  entryTypes?: string[] | null
  search?: string | null
  page?: number
  pageSize?: number
}): Promise<CustomerLedgerStatement> {
  const { data, error } = await (supabase as unknown as {
    rpc: (
      fn: string,
      args: Record<string, unknown>,
    ) => Promise<{ data: unknown; error: Error | null }>
  }).rpc('get_customer_ledger_statement', {
    p_customer_id: params.customerId,
    p_from: params.from ?? null,
    p_to: params.to ?? null,
    p_branch_id: params.branchId ?? null,
    p_entry_types: params.entryTypes ?? null,
    p_search: params.search?.trim() || null,
    p_page: params.page ?? 1,
    p_page_size: params.pageSize ?? 50,
  })
  if (error) throw error
  const raw = (data ?? {}) as Record<string, unknown>
  const lines = Array.isArray(raw.lines) ? raw.lines : []
  return {
    customer_id: String(raw.customer_id ?? params.customerId),
    opening_balance: Number(raw.opening_balance ?? 0),
    total_sales: Number(raw.total_sales ?? 0),
    total_collections: Number(raw.total_collections ?? 0),
    total_returns: Number(raw.total_returns ?? 0),
    total_adjustments: Number(raw.total_adjustments ?? 0),
    closing_due: Number(raw.closing_due ?? 0),
    page: Number(raw.page ?? 1),
    page_size: Number(raw.page_size ?? 50),
    total_count: Number(raw.total_count ?? 0),
    lines: lines.map((row) => {
      const r = row as Record<string, unknown>
      return {
        id: String(r.id),
        occurred_at: String(r.occurred_at),
        branch_id: (r.branch_id as string | null) ?? null,
        entry_type: String(r.entry_type ?? ''),
        reference_type: (r.reference_type as string | null) ?? null,
        reference_id: (r.reference_id as string | null) ?? null,
        notes: (r.notes as string | null) ?? null,
        due_increase: Number(r.due_increase ?? 0),
        due_decrease: Number(r.due_decrease ?? 0),
        running_balance: Number(r.running_balance ?? 0),
      }
    }),
  }
}

export type CustomerSaleSummary = {
  id: string
  invoice_no: string
  created_at: string
  completed_at: string | null
  status: string
  payment_status: string
  grand_total: number
  due_total: number
}

export async function listCustomerSales(
  customerId: string,
  limit = 20,
): Promise<CustomerSaleSummary[]> {
  const { data, error } = await supabase
    .from('sales')
    .select(
      'id, invoice_no, created_at, completed_at, status, payment_status, grand_total, due_total',
    )
    .eq('customer_id', customerId)
    .is('deleted_at', null)
    .order('completed_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return (data ?? []).map((row) => ({
    id: row.id,
    invoice_no: row.invoice_no,
    created_at: row.created_at,
    completed_at: (row as { completed_at?: string | null }).completed_at ?? null,
    status: row.status,
    payment_status: row.payment_status,
    grand_total: Number(row.grand_total ?? 0),
    due_total: Number(row.due_total ?? 0),
  }))
}

export type CustomerDirectorySummary = {
  total_customers: number
  total_sales: number
  total_collections: number
  current_due: number
  completed_orders: number
}

export type CustomerDirectoryCard = Customer & {
  total_paid: number
  total_spent: number
  order_count: number
  last_activity_at: string | null
  rating: number | null
  rating_status: 'unrated' | 'provisional' | 'rated' | string
}

export async function getCustomerDirectorySummary(params?: {
  branchId?: string | null
}): Promise<CustomerDirectorySummary> {
  const { data, error } = await (supabase as unknown as {
    rpc: (
      fn: string,
      args: Record<string, unknown>,
    ) => Promise<{ data: unknown; error: Error | null }>
  }).rpc('get_customer_directory_summary', {
    p_branch_id: params?.branchId ?? null,
  })
  if (error) throw error
  const raw = (data ?? {}) as Record<string, unknown>
  return {
    total_customers: Number(raw.total_customers ?? 0),
    total_sales: Number(raw.total_sales ?? 0),
    total_collections: Number(raw.total_collections ?? 0),
    current_due: Number(raw.current_due ?? 0),
    completed_orders: Number(raw.completed_orders ?? 0),
  }
}

export type CustomerExportRow = Pick<
  Customer,
  | 'id'
  | 'name'
  | 'phone'
  | 'email'
  | 'address'
  | 'district'
  | 'status'
  | 'current_due'
  | 'current_advance'
  | 'total_spent'
  | 'total_paid'
  | 'created_at'
>

/**
 * Every customer matching the directory filters, for CSV / print / PDF export.
 * Reads the table in 1000-row chunks (the directory RPC caps pages at 100, which
 * would take hundreds of calls for the full customer list).
 */
export async function listAllCustomersForExport(
  filters: Pick<CustomerFilters, 'search' | 'status' | 'dueOnly'> & { branchId?: string | null } = {},
): Promise<CustomerExportRow[]> {
  const CHUNK = 1000
  const search = filters.search?.trim().replace(/[,()%*\\]/g, ' ').trim()
  const rows: CustomerExportRow[] = []
  for (let from = 0; ; from += CHUNK) {
    let q = supabase
      .from('customers')
      .select(
        'id, name, phone, email, address, district, status, current_due, current_advance, total_spent, total_paid, created_at',
      )
      .is('deleted_at', null)
      .order('name', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + CHUNK - 1)
    if (filters.status) q = q.eq('status', filters.status)
    if (filters.dueOnly) q = q.gt('current_due', 0)
    if (filters.branchId) q = q.or(`branch_id.is.null,branch_id.eq.${filters.branchId}`)
    if (search) {
      q = q.or(
        ['name', 'phone', 'email', 'district'].map((col) => `${col}.ilike.%${search}%`).join(','),
      )
    }
    const { data, error } = await q
    if (error) throw error
    rows.push(...((data ?? []) as CustomerExportRow[]))
    if (!data || data.length < CHUNK) break
  }
  return rows
}

export async function listCustomerDirectoryCards(
  filters: CustomerFilters & {
    sortBy?: string
    sortDir?: 'asc' | 'desc'
    dueMin?: number | null
    dueMax?: number | null
    branchId?: string | null
  } = {},
): Promise<{ items: CustomerDirectoryCard[]; total: number }> {
  const { data, error } = await (supabase as unknown as {
    rpc: (
      fn: string,
      args: Record<string, unknown>,
    ) => Promise<{ data: unknown; error: Error | null }>
  }).rpc('get_customer_directory_cards', {
    p_search: filters.search?.trim() || null,
    p_status: filters.status ?? null,
    p_due_only: filters.dueOnly ?? false,
    p_due_min: filters.dueMin ?? null,
    p_due_max: filters.dueMax ?? null,
    p_branch_id: filters.branchId ?? null,
    p_sort_by: filters.sortBy ?? 'name',
    p_sort_dir: filters.sortDir ?? 'asc',
    p_page: filters.page ?? 1,
    p_page_size: filters.pageSize ?? 30,
  })
  if (error) throw error
  const raw = (data ?? {}) as Record<string, unknown>
  const items = Array.isArray(raw.items) ? raw.items : []
  return {
    total: Number(raw.total_count ?? 0),
    items: items.map((row) => {
      const r = row as Record<string, unknown>
      const ratingStatusRaw = String(r.rating_status ?? 'unrated')
      const rating_status =
        ratingStatusRaw === 'provisional' || ratingStatusRaw === 'rated'
          ? ratingStatusRaw
          : 'unrated'
      return {
        ...(r as unknown as Customer),
        id: String(r.id),
        name: String(r.name ?? ''),
        phone: String(r.phone ?? ''),
        email: (r.email as string | null) ?? null,
        address: (r.address as string | null) ?? null,
        district: (r.district as string | null) ?? null,
        status: String(r.status ?? 'active'),
        current_due: Number(r.current_due ?? 0),
        current_advance: Number(r.current_advance ?? 0),
        organization_id: String(r.organization_id ?? ''),
        branch_id: (r.branch_id as string | null) ?? null,
        barcode: (r.barcode as string | null) ?? null,
        preferred_channel: (r.preferred_channel as string | null) ?? null,
        notes: (r.notes as string | null) ?? null,
        created_at: String(r.created_at ?? ''),
        updated_at: String(r.updated_at ?? ''),
        created_by: (r.created_by as string | null) ?? null,
        updated_by: (r.updated_by as string | null) ?? null,
        deleted_at: (r.deleted_at as string | null) ?? null,
        total_paid: Number(r.total_paid ?? 0),
        total_spent: Number(r.total_spent ?? 0),
        order_count: Number(r.order_count ?? 0),
        last_activity_at: (r.last_activity_at as string | null) ?? null,
        rating: r.rating == null ? null : Number(r.rating),
        rating_status,
      }
    }),
  }
}

export const customersRepository = {
  listCustomers,
  searchCustomers,
  getCustomer,
  createCustomer,
  updateCustomer,
  softDeleteCustomer,
  listCustomerLedger,
  listCustomerCollections,
  getCustomerLedgerStatement,
  listCustomerSales,
  getCustomerDirectorySummary,
  listCustomerDirectoryCards,
}
