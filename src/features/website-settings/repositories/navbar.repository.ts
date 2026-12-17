import { storefrontSupabase, supabase } from '@/lib/supabase/client'
import { brandConfig } from '@/config/brand'
import { resolveStorefrontOrgId } from '@/features/storefront/repositories/storefront-catalog.repository'
import { validateProductImageFile } from '@/features/products/repositories/catalog.repository'
import { getDefaultNavbarNavLinks } from '../lib/default-nav-links'
import { PUBLIC_NAVBAR_COLUMNS } from '../../../../shared/storefront-feed'
import { readFeedShell } from '@/features/storefront/lib/home-feed'
import type {
  NavbarNavLink,
  NavbarSettings,
  NavbarSettingsInput,
  PublicNavbarSettings,
} from '../types/navbar.types'

const BUCKET = 'website-media'

// Table not yet in generated Database types
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any

type RawRow = {
  id: string
  organization_id: string
  location_text: string | null
  phone: string | null
  facebook_url: string | null
  instagram_url: string | null
  youtube_url: string | null
  tiktok_url: string | null
  menu_category_ids: string[] | null
  nav_links?: unknown
}

function resolveMediaUrl(pathOrUrl: string | null | undefined): string {
  if (!pathOrUrl) return ''
  if (
    pathOrUrl.startsWith('http://') ||
    pathOrUrl.startsWith('https://') ||
    pathOrUrl.startsWith('blob:') ||
    pathOrUrl.startsWith('/') ||
    pathOrUrl.startsWith('data:')
  ) {
    return pathOrUrl
  }
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(pathOrUrl)
  return data.publicUrl || pathOrUrl
}

function normalizeNavLinks(raw: unknown): NavbarNavLink[] {
  // null/undefined = never configured → show defaults.
  // [] = user cleared all custom links → keep empty (do not revive defaults).
  if (raw == null) return getDefaultNavbarNavLinks()
  if (!Array.isArray(raw)) return getDefaultNavbarNavLinks()
  return raw
    .map((item, index) => {
      const row = item as Record<string, unknown>
      const iconPath = typeof row.iconPath === 'string' ? row.iconPath : null
      const iconUrlRaw = typeof row.iconUrl === 'string' ? row.iconUrl : ''
      const iconUrl = resolveMediaUrl(iconPath || iconUrlRaw)
      return {
        id:
          typeof row.id === 'string' && row.id
            ? row.id
            : `link-${index}-${Date.now()}`,
        label: typeof row.label === 'string' ? row.label : `Link ${index + 1}`,
        href: typeof row.href === 'string' ? row.href : '/shop',
        iconUrl,
        iconPath,
      }
    })
    .filter((l) => l.label.trim().length > 0)
}

function defaults(orgId: string): NavbarSettings {
  return {
    id: null,
    organizationId: orgId,
    locationText: 'Dhaka, Bangladesh',
    phone: brandConfig.phone,
    facebookUrl: 'https://facebook.com',
    instagramUrl: 'https://instagram.com',
    youtubeUrl: 'https://youtube.com',
    tiktokUrl: 'https://tiktok.com',
    menuCategoryIds: [],
    navLinks: getDefaultNavbarNavLinks(),
  }
}

function mapRow(row: RawRow): NavbarSettings {
  return {
    id: row.id,
    organizationId: row.organization_id,
    locationText: row.location_text?.trim() || 'Dhaka, Bangladesh',
    phone: row.phone?.trim() || brandConfig.phone,
    facebookUrl: row.facebook_url?.trim() || '',
    instagramUrl: row.instagram_url?.trim() || '',
    youtubeUrl: row.youtube_url?.trim() || '',
    tiktokUrl: row.tiktok_url?.trim() || '',
    menuCategoryIds: Array.isArray(row.menu_category_ids) ? row.menu_category_ids : [],
    navLinks: normalizeNavLinks(row.nav_links),
  }
}

function toPublic(settings: NavbarSettings): PublicNavbarSettings {
  return {
    locationText: settings.locationText,
    phone: settings.phone,
    facebookUrl: settings.facebookUrl,
    instagramUrl: settings.instagramUrl,
    youtubeUrl: settings.youtubeUrl,
    tiktokUrl: settings.tiktokUrl,
    menuCategoryIds: settings.menuCategoryIds,
    navLinks: settings.navLinks,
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

export async function getNavbarSettings(): Promise<NavbarSettings> {
  const orgId = await requireOrgId()
  const { data, error } = await db
    .from('website_navbar_settings')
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

export async function saveNavbarSettings(input: NavbarSettingsInput): Promise<NavbarSettings> {
  const orgId = await requireOrgId()
  const { data: auth } = await supabase.auth.getUser()
  const userId = auth.user?.id ?? null

  const navLinks = input.navLinks.map((link, index) => ({
    id: link.id || `link-${index}`,
    label: link.label.trim(),
    href: link.href.trim() || '/shop',
    iconUrl: link.iconUrl.trim(),
    iconPath: link.iconPath ?? null,
  }))

  const payload = {
    organization_id: orgId,
    location_text: input.locationText.trim() || 'Dhaka, Bangladesh',
    phone: input.phone.trim(),
    facebook_url: input.facebookUrl.trim(),
    instagram_url: input.instagramUrl.trim(),
    youtube_url: input.youtubeUrl.trim(),
    tiktok_url: input.tiktokUrl.trim(),
    menu_category_ids: input.menuCategoryIds,
    nav_links: navLinks,
    updated_by: userId,
    created_by: userId,
  }

  const { data, error } = await db
    .from('website_navbar_settings')
    .upsert(payload, { onConflict: 'organization_id' })
    .select('*')
    .single()

  if (error) throw error

  const selected = new Set(input.menuCategoryIds)
  const { data: cats, error: catErr } = await supabase
    .from('categories')
    .select('id')
    .eq('organization_id', orgId)
    .is('deleted_at', null)
    .eq('is_active', true)

  if (catErr) throw catErr

  const rows = cats ?? []
  if (rows.length > 0 && selected.size > 0) {
    const onIds = rows.filter((c) => selected.has(c.id)).map((c) => c.id)
    const offIds = rows.filter((c) => !selected.has(c.id)).map((c) => c.id)

    if (onIds.length > 0) {
      const { error: onErr } = await supabase
        .from('categories')
        .update({ show_in_menu: true })
        .in('id', onIds)
      if (onErr) throw onErr
    }
    if (offIds.length > 0) {
      const { error: offErr } = await supabase
        .from('categories')
        .update({ show_in_menu: false })
        .in('id', offIds)
      if (offErr) throw offErr
    }
  }

  return mapRow(data as RawRow)
}

export async function uploadNavbarLinkIcon(linkId: string, file: File): Promise<{
  path: string
  url: string
}> {
  const orgId = await requireOrgId()

  // Same rules as product image upload (JPEG/PNG/WebP, max 2MB)
  const validationError = validateProductImageFile(file)
  if (validationError) throw new Error(validationError)

  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
  const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
  const path = `${orgId}/navbar/${linkId}/${safeName}`

  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    cacheControl: '31536000',
    upsert: false,
    contentType: file.type || 'image/jpeg',
  })
  if (error) throw error

  return { path, url: resolveMediaUrl(path) }
}

export async function fetchPublicNavbarSettings(): Promise<PublicNavbarSettings> {
  const publicDb = storefrontSupabase as typeof db
  try {
    const primed = (await readFeedShell())?.data.navbar
    const orgId = primed ? 'public' : await resolveStorefrontOrgId()
    const { data, error } = primed
      ? { data: primed, error: null }
      : await publicDb
          .from('website_navbar_settings')
          .select(PUBLIC_NAVBAR_COLUMNS)
          .eq('organization_id', orgId)
          .maybeSingle()

    // Storefront never shows the hard-coded default nav links: when no links are
    // configured, the header shows only the fixed Home link.
    if (error || !data) return { ...toPublic(defaults(orgId)), navLinks: [] }

    const row = data as RawRow
    const settings = toPublic(mapRow({ ...row, id: 'public', organization_id: orgId }))
    return Array.isArray(row.nav_links) ? settings : { ...settings, navLinks: [] }
  } catch {
    return { ...toPublic(defaults('public')), navLinks: [] }
  }
}
