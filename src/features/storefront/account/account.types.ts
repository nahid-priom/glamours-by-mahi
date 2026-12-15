import type { OrderStatus } from '@/lib/constants'

export type CustomerLinkStatus = 'linked' | 'pending_historical' | 'new' | 'identity_conflict'
export type ProvisioningStatus = 'complete' | 'incomplete'

/** Authenticated website customer account (Supabase Auth + ERP mapping). */
export interface AccountSession {
  authUserId: string
  customerId: string | null
  customerCode?: string | null
  linkStatus: CustomerLinkStatus
  provisioningStatus: ProvisioningStatus
  identityConflict: boolean
  historicalOrdersVisible: boolean
  name: string
  phone: string
  email: string
  address?: string
  district?: string
  delivery_area?: string
}

export type AddressLabel = 'Home' | 'Office' | 'Other'

export interface SavedAddress {
  id: string
  fullName: string
  phone: string
  district: string
  area: string
  address: string
  label: AddressLabel
  isDefault: boolean
}

export interface AccountStats {
  totalOrders: number
  delivered: number
  pending: number
  processing: number
  completed: number
  cancelled: number
  inProgress: number
  returned: number
  totalSpent: number
  wishlistCount: number
}

export interface AccountOrderFilters {
  search?: string
  status?: OrderStatus | 'all'
}

export interface AccountOrderLine {
  saleItemId: string
  variantId: string
  qty: number
  unitPrice: number
  lineTotal: number
  productName: string
  imageUrl?: string | null
}

export interface AccountOrder {
  id: string
  invoiceNo: string
  status: string
  fulfilmentStatus: string | null
  paymentStatus: string | null
  grandTotal: number
  dueTotal: number
  discount: number
  shipping: number
  deliveryAddress: string | null
  deliveryDistrict: string | null
  createdAt: string
  completedAt: string | null
  items: AccountOrderLine[]
}

export interface LookupAuthResult {
  has_account: boolean
  identifier_kind: 'phone' | 'email'
}
