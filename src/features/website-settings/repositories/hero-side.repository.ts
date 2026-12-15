import { storefrontSupabase, supabase } from '@/lib/supabase/client'
import { resolveStorefrontOrgId } from '@/features/storefront/repositories/storefront-catalog.repository'
import { CURRENT_HERO_SIDE_PROMOS } from '../lib/default-hero-content'
import type {
  HeroSidePromo,
  HeroSidePromoInput,
  HeroSideSettings,
  HeroSideSettingsInput,
  HeroSideVariant,
  PublicHeroSideSettings,
} from '../types/hero-side.types'
import { resolveWebsiteMediaUrl } from './hero.repository'

const BUCKET = 'website-media'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any

type RawRow = {
  id: string
  organization_id: string
  promos: unknown
}

function asVariant(value: unknown): HeroSideVariant {
  if (value === 'overlay-hot' || value === 'overlay-new' || value === 'image') return value
  return 'image'
}

function asHex(value: unknown, fallback: string): string {
  const raw = String(value ?? '').trim()
  if (/^#([0-9A-Fa-f]{6})$/.test(raw)) return raw.toUpperCase()
  if (/^[0-9A-Fa-f]{6}$/.test(raw)) return `#${raw.toUpperCase()}`
  return fallback
}

function normalizePromo(raw: unknown, index: number): HeroSidePromo {
  const fallback = CURRENT_HERO_SIDE_PROMOS[index] ?? CURRENT_HERO_SIDE_PROMOS[0]
  if (!raw || typeof raw !== 'object') {
    return withUrls({
      id: fallback.id,
      title: fallback.title,
      subtitle: fallback.subtitle ?? '',
      ctaLabel: fallback.ctaLabel ?? '',
      linkUrl: fallback.linkUrl,
      imagePath: '',
      mobileImagePath: '',
      variant: fallback.variant,
      titleColor: asHex(fallback.titleColor, '#FFFFFF'),
      subtitleColor: asHex(fallback.subtitleColor, '#FFFFFF'),
      buttonBgColor: asHex(fallback.buttonBgColor, '#D4AF37'),
      buttonTextColor: asHex(fallback.buttonTextColor, '#2D070F'),
      buttonBorderColor: asHex(fallback.buttonBorderColor, '#D4AF37'),
    })
  }

  const row = raw as Record<string, unknown>
  const imagePath = String(row.imagePath ?? row.image_path ?? '')
  const mobileImagePath = String(row.mobileImagePath ?? row.mobile_image_path ?? '')
  return withUrls({
    id: String(row.id ?? fallback.id),
    title: String(row.title ?? fallback.title),
    subtitle: String(row.subtitle ?? fallback.subtitle ?? ''),
    ctaLabel: String(row.ctaLabel ?? row.cta_label ?? fallback.ctaLabel ?? ''),
    linkUrl: String(row.linkUrl ?? row.link_url ?? fallback.linkUrl),
    imagePath,
    mobileImagePath,
    variant: asVariant(row.variant ?? fallback.variant),
    titleColor: asHex(row.titleColor ?? row.title_color, fallback.titleColor ?? '#FFFFFF'),
    subtitleColor: asHex(
      row.subtitleColor ?? row.subtitle_color,
      fallback.subtitleColor ?? '#FFFFFF',
    ),
    buttonBgColor: asHex(
      row.buttonBgColor ?? row.button_bg_color,
      fallback.buttonBgColor ?? '#D4AF37',
    ),
    buttonTextColor: asHex(
      row.buttonTextColor ?? row.button_text_color,
      fallback.buttonTextColor ?? '#2D070F',
    ),
    buttonBorderColor: asHex(
      row.buttonBorderColor ?? row.button_border_color,
      fallback.buttonBorderColor ?? '#D4AF37',
    ),
  })
}

function withUrls(promo: Omit<HeroSidePromo, 'imageUrl' | 'mobileImageUrl'>): HeroSidePromo {
  return {
    ...promo,
    imageUrl: resolveWebsiteMediaUrl(promo.imagePath),
    mobileImageUrl: resolveWebsiteMediaUrl(promo.mobileImagePath),
  }
}

function normalizePromos(value: unknown): HeroSidePromo[] {
  const rows = Array.isArray(value) ? value : []
  const base = CURRENT_HERO_SIDE_PROMOS.map((promo, index) =>
    normalizePromo(rows[index] ?? promo, index),
  )
  return base.slice(0, 3)
}

function defaults(orgId: string): HeroSideSettings {
  return {
    id: null,
    organizationId: orgId,
    promos: CURRENT_HERO_SIDE_PROMOS.map((p, i) => normalizePromo(p, i)),
  }
}

function mapRow(row: RawRow): HeroSideSettings {
  return {
    id: row.id,
    organizationId: row.organization_id,
    promos: normalizePromos(row.promos),
  }
}

function toPublic(settings: HeroSideSettings): PublicHeroSideSettings {
  return { promos: settings.promos }
}

function toStoragePromo(promo: HeroSidePromoInput) {
  return {
    id: promo.id,
    title: promo.title.trim(),
    subtitle: (promo.subtitle ?? '').trim(),
    ctaLabel: (promo.ctaLabel ?? '').trim(),
    linkUrl: promo.linkUrl.trim() || '/shop',
    imagePath: (promo.imagePath ?? '').trim(),
    mobileImagePath: (promo.mobileImagePath ?? '').trim(),
    variant: asVariant(promo.variant),
    titleColor: asHex(promo.titleColor, '#FFFFFF'),
    subtitleColor: asHex(promo.subtitleColor, '#FFFFFF'),
    buttonBgColor: asHex(promo.buttonBgColor, '#D4AF37'),
    buttonTextColor: asHex(promo.buttonTextColor, '#2D070F'),
    buttonBorderColor: asHex(promo.buttonBorderColor, '#D4AF37'),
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

export async function getHeroSideSettings(): Promise<HeroSideSettings> {
  const orgId = await requireOrgId()
  const { data, error } = await db
    .from('website_hero_side_settings')
    .select('*')
    .eq('organization_id', orgId)
    .maybeSingle()

  if (error) throw error
  if (!data) return defaults(orgId)
  return mapRow(data as RawRow)
}

export async function saveHeroSideSettings(
  input: HeroSideSettingsInput,
): Promise<HeroSideSettings> {
  const orgId = await requireOrgId()
  const { data: auth } = await supabase.auth.getUser()
  const userId = auth.user?.id ?? null

  const payload = {
    organization_id: orgId,
    promos: input.promos.slice(0, 3).map(toStoragePromo),
    updated_by: userId,
  }

  const { data: existing } = await db
    .from('website_hero_side_settings')
    .select('id')
    .eq('organization_id', orgId)
    .maybeSingle()

  if (existing?.id) {
    const { data, error } = await db
      .from('website_hero_side_settings')
      .update(payload)
      .eq('id', existing.id)
      .select('*')
      .single()
    if (error) throw error
    return mapRow(data as RawRow)
  }

  const { data, error } = await db
    .from('website_hero_side_settings')
    .insert({ ...payload, created_by: userId })
    .select('*')
    .single()
  if (error) throw error
  return mapRow(data as RawRow)
}

export async function uploadHeroSideImage(
  promoId: string,
  file: File,
  kind: 'desktop' | 'mobile' = 'desktop',
): Promise<string> {
  const orgId = await requireOrgId()
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']
  if (!allowed.includes(file.type)) {
    throw new Error('Unsupported image format. Use JPEG, PNG, WebP or AVIF.')
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image must be under 5MB.')
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || 'webp'
  const path = `${orgId}/hero-side/${promoId}/${kind}-${Date.now()}.${ext}`

  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    cacheControl: '31536000',
    upsert: false,
    contentType: file.type,
  })
  if (error) throw error
  return path
}

export async function fetchPublicHeroSideSettings(): Promise<PublicHeroSideSettings> {
  const publicDb = storefrontSupabase as typeof db
  try {
    const orgId = await resolveStorefrontOrgId()
    const { data, error } = await publicDb
      .from('website_hero_side_settings')
      .select('promos, organization_id')
      .eq('organization_id', orgId)
      .maybeSingle()

    if (error || !data) return toPublic(defaults(orgId))
    return toPublic(
      mapRow({
        id: 'public',
        organization_id: orgId,
        promos: (data as RawRow).promos,
      }),
    )
  } catch {
    return toPublic(defaults('public'))
  }
}
