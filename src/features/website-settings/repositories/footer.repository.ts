import { storefrontSupabase, supabase } from '@/lib/supabase/client'
import { resolveStorefrontOrgId } from '@/features/storefront/repositories/storefront-catalog.repository'
import {
  getDefaultFooterColumns,
  getDefaultFooterSettingsInput,
  getDefaultFooterShowrooms,
} from '../lib/default-footer-content'
import type {
  FooterColumn,
  FooterLink,
  FooterSettings,
  FooterSettingsInput,
  FooterShowroom,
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
  facebook_url?: string | null
  instagram_url?: string | null
  whatsapp?: string | null
  columns?: unknown
  showrooms?: unknown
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

function normalizeShowrooms(raw: unknown): FooterShowroom[] {
  if (!Array.isArray(raw)) return getDefaultFooterShowrooms()
  const rooms = raw
    .map((item, index): FooterShowroom | null => {
      if (!item || typeof item !== 'object') return null
      const row = item as Record<string, unknown>
      const name = typeof row.name === 'string' ? row.name.trim() : ''
      if (!name) return null
      const phonesRaw = Array.isArray(row.phones) ? row.phones : []
      const phones = phonesRaw
        .map((p) => (typeof p === 'string' ? p.trim() : ''))
        .filter(Boolean)
      return {
        id:
          typeof row.id === 'string' && row.id.trim()
            ? row.id.trim()
            : `showroom-${index}`,
        name,
        subtitle: typeof row.subtitle === 'string' ? row.subtitle.trim() : '',
        address: typeof row.address === 'string' ? row.address.trim() : '',
        phones: phones.length > 0 ? phones : [''],
        directionsUrl:
          typeof row.directionsUrl === 'string' ? row.directionsUrl.trim() : '',
      }
    })
    .filter((s): s is FooterShowroom => Boolean(s))
  return rooms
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
  const showrooms =
    row.showrooms == null ? d.showrooms : normalizeShowrooms(row.showrooms)
  return {
    id: row.id,
    organizationId: row.organization_id,
    aboutText: row.about_text?.trim() || d.aboutText,
    address: row.address?.trim() || d.address,
    phone: row.phone?.trim() || d.phone,
    email: row.email?.trim() || d.email,
    facebookUrl: row.facebook_url?.trim() || '',
    instagramUrl: row.instagram_url?.trim() || '',
    whatsapp: row.whatsapp?.trim() || '',
    columns: normalizeColumns(row.columns),
    showrooms,
  }
}

function toPublic(settings: FooterSettings): PublicFooterSettings {
  return {
    aboutText: settings.aboutText,
    address: settings.address,
    phone: settings.phone,
    email: settings.email,
    facebookUrl: settings.facebookUrl,
    instagramUrl: settings.instagramUrl,
    whatsapp: settings.whatsapp,
    columns: settings.columns,
    showrooms: settings.showrooms,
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
  const showrooms = normalizeShowrooms(input.showrooms).map((room) => ({
    ...room,
    phones: room.phones.map((p) => p.trim()).filter(Boolean),
  }))

  const payload = {
    organization_id: orgId,
    about_text: input.aboutText.trim() || d.aboutText,
    address: input.address.trim() || d.address,
    phone: input.phone.trim() || d.phone,
    email: input.email.trim() || d.email,
    facebook_url: input.facebookUrl.trim(),
    instagram_url: input.instagramUrl.trim(),
    whatsapp: input.whatsapp.trim(),
    columns,
    showrooms,
    updated_by: userId,
    created_by: userId,
  }

  const upserted = await db
    .from('website_footer_settings')
    .upsert(payload, { onConflict: 'organization_id' })
    .select('*')
    .single()

  if (!upserted.error && upserted.data) {
    return mapRow(upserted.data as RawRow)
  }

  const message = String(upserted.error?.message ?? '')
  const missingOptional =
    message.includes('facebook_url') ||
    message.includes('instagram_url') ||
    message.includes('whatsapp') ||
    message.includes('showrooms') ||
    upserted.error?.code === 'PGRST204'

  if (missingOptional) {
    const {
      facebook_url: _fb,
      instagram_url: _ig,
      whatsapp: _wa,
      showrooms: _rooms,
      ...legacyPayload
    } = payload
    const legacy = await db
      .from('website_footer_settings')
      .upsert(legacyPayload, { onConflict: 'organization_id' })
      .select('*')
      .single()
    if (legacy.error) throw legacy.error
    return {
      ...mapRow(legacy.data as RawRow),
      facebookUrl: input.facebookUrl.trim(),
      instagramUrl: input.instagramUrl.trim(),
      whatsapp: input.whatsapp.trim(),
      showrooms,
    }
  }

  throw upserted.error
}

export async function fetchPublicFooterSettings(): Promise<PublicFooterSettings> {
  const publicDb = storefrontSupabase as typeof db
  try {
    const orgId = await resolveStorefrontOrgId()
    const full = await publicDb
      .from('website_footer_settings')
      .select(
        'about_text, address, phone, email, facebook_url, instagram_url, whatsapp, columns, showrooms',
      )
      .eq('organization_id', orgId)
      .maybeSingle()

    if (!full.error && full.data) {
      return toPublic(
        mapRow({ ...(full.data as RawRow), id: 'public', organization_id: orgId }),
      )
    }

    const social = await publicDb
      .from('website_footer_settings')
      .select(
        'about_text, address, phone, email, facebook_url, instagram_url, whatsapp, columns',
      )
      .eq('organization_id', orgId)
      .maybeSingle()

    if (!social.error && social.data) {
      return toPublic(
        mapRow({ ...(social.data as RawRow), id: 'public', organization_id: orgId }),
      )
    }

    const legacy = await publicDb
      .from('website_footer_settings')
      .select('about_text, address, phone, email, columns')
      .eq('organization_id', orgId)
      .maybeSingle()

    if (legacy.error || !legacy.data) return toPublic(defaults(orgId))
    return toPublic(
      mapRow({ ...(legacy.data as RawRow), id: 'public', organization_id: orgId }),
    )
  } catch {
    return toPublic(defaults('public'))
  }
}
