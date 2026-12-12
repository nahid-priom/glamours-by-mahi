export const HERO_SIDE_VARIANTS = ['image', 'overlay-hot', 'overlay-new'] as const
export type HeroSideVariant = (typeof HERO_SIDE_VARIANTS)[number]

export type HeroSidePromo = {
  id: string
  title: string
  subtitle: string
  ctaLabel: string
  linkUrl: string
  imagePath: string
  mobileImagePath: string
  variant: HeroSideVariant
  titleColor: string
  subtitleColor: string
  buttonBgColor: string
  buttonTextColor: string
  buttonBorderColor: string
  /** Resolved public URL for admin preview / storefront */
  imageUrl?: string | null
  mobileImageUrl?: string | null
}

export type HeroSidePromoInput = {
  id: string
  title: string
  subtitle?: string
  ctaLabel?: string
  linkUrl: string
  imagePath?: string
  mobileImagePath?: string
  variant: HeroSideVariant
  titleColor?: string
  subtitleColor?: string
  buttonBgColor?: string
  buttonTextColor?: string
  buttonBorderColor?: string
}

export type HeroSideSettings = {
  id: string | null
  organizationId: string
  promos: HeroSidePromo[]
}

export type HeroSideSettingsInput = {
  promos: HeroSidePromoInput[]
}

export type PublicHeroSideSettings = {
  promos: HeroSidePromo[]
}
