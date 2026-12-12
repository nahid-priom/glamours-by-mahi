export type NavbarNavLink = {
  id: string
  label: string
  href: string
  /** Resolved public URL for preview / storefront */
  iconUrl: string
  /** Storage path when uploaded to website-media (optional) */
  iconPath?: string | null
}

export type NavbarSettings = {
  id: string | null
  organizationId: string
  locationText: string
  phone: string
  facebookUrl: string
  instagramUrl: string
  youtubeUrl: string
  tiktokUrl: string
  menuCategoryIds: string[]
  navLinks: NavbarNavLink[]
}

export type NavbarSettingsInput = {
  locationText: string
  phone: string
  facebookUrl: string
  instagramUrl: string
  youtubeUrl: string
  tiktokUrl: string
  menuCategoryIds: string[]
  navLinks: NavbarNavLink[]
}

export type PublicNavbarSettings = {
  locationText: string
  phone: string
  facebookUrl: string
  instagramUrl: string
  youtubeUrl: string
  tiktokUrl: string
  menuCategoryIds: string[]
  navLinks: NavbarNavLink[]
}
