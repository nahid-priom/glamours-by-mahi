export type FooterLink = {
  id: string
  label: string
  href: string
}

export type FooterColumn = {
  id: string
  title: string
  links: FooterLink[]
}

/** Physical showroom / outlet card shown in the storefront footer. */
export type FooterShowroom = {
  id: string
  name: string
  subtitle: string
  address: string
  /** One or more phone numbers shown under the address. */
  phones: string[]
  /** Maps / directions URL (optional). */
  directionsUrl: string
}

export type FooterSettings = {
  id: string | null
  organizationId: string
  aboutText: string
  address: string
  phone: string
  email: string
  facebookUrl: string
  instagramUrl: string
  whatsapp: string
  columns: FooterColumn[]
  showrooms: FooterShowroom[]
}

export type FooterSettingsInput = {
  aboutText: string
  address: string
  phone: string
  email: string
  facebookUrl: string
  instagramUrl: string
  whatsapp: string
  columns: FooterColumn[]
  showrooms: FooterShowroom[]
}

export type PublicFooterSettings = {
  aboutText: string
  address: string
  phone: string
  email: string
  facebookUrl: string
  instagramUrl: string
  whatsapp: string
  columns: FooterColumn[]
  showrooms: FooterShowroom[]
}
