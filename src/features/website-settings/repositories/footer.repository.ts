import { supabase } from '@/lib/supabase/client'
import { resolveStorefrontOrgId } from '@/features/storefront/repositories/storefront-catalog.repository'
import {
  getDefaultFooterColumns,
  getDefaultFooterSettingsInput,
} from '../lib/default-footer-content'
import type {
  FooterColumn,
  FooterLink,
  FooterSettings,
  FooterSettingsInput,
  PublicFooterSettings,
} from '../types/footer.types'

// Table not yet in generated Database types
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any

type RawRow = {
  id: string
  organization_id: string
  about_text: string | null
  address: string | null
  phone: string | null
  email: string | null
  columns?: unknown
}

function normalizeLinks(raw: unknown): FooterLink[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((item, index): FooterLink | null => {
      if (!item || typeof item !== 'object') return null
      const row = item as Record<string, unknown>
      const label = typeof row.label === 'string' ? row.label.trim() : ''
      if (!label) return null
      return {
        id:
          typeof row.id === 'string' && row.id.trim()
            ? row.id.trim()
            : `link-${index}`,
        label,
        href: typeof row.href === 'string' && row.href.trim() ? row.href.trim() : '/',
      }
    })
    .filter((l): l is FooterLink => Boolean(l))
}

function normalizeColumns(raw: unknown): FooterColumn[] {
  if (!Array.isArray(raw) || raw.length === 0) return getDefaultFooterColumns()
  const cols = raw
    .map((item, index): FooterColumn | null => {
      if (!item || typeof item !== 'object') return null
      const row = item as Record<string, unknown>
      const title = typeof row.title === 'string' ? row.title.trim() : ''
      if (!title) return null
      return {
        id:
          typeof row.id === 'string' && row.id.trim()
            ? row.id.trim()
            : `col-${index}`,
        title,
        links: normalizeLinks(row.links),
      }
    })
    .filter((c): c is FooterColumn => Boolean(c))
  return cols.length > 0 ? cols : getDefaultFooterColumns()
}

function defaults(orgId: string): FooterSettings {
  const d = getDefaultFooterSettingsInput()
  return {
    id: null,
    organizationId: orgId,
    ...d,
  }
}

function mapRow(row: RawRow): FooterSettings {
  const d = getDefaultFooterSettingsInput()
  return {
    id: row.id,
    organizationId: row.organization_id,
    aboutText: row.about_text?.trim() || d.aboutText,
    address: row.address?.trim() || d.address,
    phone: row.phone?.trim() || d.phone,
    email: row.email?.trim() || d.email,
    columns: normalizeColumns(row.columns),
  }
}

function toPublic(settings: FooterSettings): PublicFooterSettings {
  return {
    aboutText: settings.aboutText,
    address: settings.address,
    phone: settings.phone,
    email: settings.email,
    columns: settings.columns,
  }
}

async function requireOrgId(): Promise<string> {
  const { data: auth } = await supabase.auth.getUser()
  const userId = auth.user?.id
  if (!userId) throw new Error('Not authenticated')

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('organization_id')
    .eq('id', userId)
    .maybeSingle()

  if (error) throw error
  if (!profile?.organization_id) throw new Error('Organization not found')
  return profile.organization_id
}

export async function getFooterSettings(): Promise<FooterSettings> {
  const orgId = await requireOrgId()
  const { data, error } = await db
    .from('website_footer_settings')
    .select('*')
    .eq('organization_id', orgId)
    .maybeSingle()

  if (error) {
    if (error.code === '42P01' || error.message?.includes('does not exist')) {
      return defaults(orgId)
    }
    throw error
  }

  return data ? mapRow(data as RawRow) : defaults(orgId)
}

export async function saveFooterSettings(input: FooterSettingsInput): Promise<FooterSettings> {
  const orgId = await requireOrgId()
  const { data: auth } = await supabase.auth.getUser()
  const userId = auth.user?.id ?? null
  const d = getDefaultFooterSettingsInput()

  const columns = normalizeColumns(input.columns)

  const payload = {
    organization_id: orgId,
    about_text: input.aboutText.trim() || d.aboutText,
    address: input.address.trim() || d.address,
    phone: input.phone.trim() || d.phone,
    email: input.email.trim() || d.email,
    columns,
    updated_by: userId,
    created_by: userId,
  }

  const { data, error } = await db
    .from('website_footer_settings')
    .upsert(payload, { onConflict: 'organization_id' })
    .select('*')
    .single()

  if (error) throw error
  return mapRow(data as RawRow)
}

export async function fetchPublicFooterSettings(): Promise<PublicFooterSettings> {
  try {
    const orgId = await resolveStorefrontOrgId()
    const { data, error } = await db
      .from('website_footer_settings')
      .select('about_text, address, phone, email, columns')
      .eq('organization_id', orgId)
      .maybeSingle()

    if (error || !data) return toPublic(defaults(orgId))
    return toPublic(mapRow({ ...(data as RawRow), id: 'public', organization_id: orgId }))
  } catch {
    return toPublic(defaults('public'))
  }
}
