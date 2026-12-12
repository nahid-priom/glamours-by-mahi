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

export type FooterSettings = {
  id: string | null
  organizationId: string
  aboutText: string
  address: string
  phone: string
  email: string
  columns: FooterColumn[]
}

export type FooterSettingsInput = {
  aboutText: string
  address: string
  phone: string
  email: string
  columns: FooterColumn[]
}

export type PublicFooterSettings = {
  aboutText: string
  address: string
  phone: string
  email: string
  columns: FooterColumn[]
}
