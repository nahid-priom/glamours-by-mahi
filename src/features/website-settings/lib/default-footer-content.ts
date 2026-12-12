import { brandConfig } from '@/config/brand'
import type { FooterColumn, FooterLink, FooterSettingsInput } from '../types/footer.types'

/** Matches the current hardcoded storefront footer — POS inputs start from this. */
export function getDefaultFooterColumns(): FooterColumn[] {
  return [
    {
      id: 'col-shop',
      title: 'Shop',
      links: [
        { id: 'shop-all', label: 'All products', href: '/shop' },
        { id: 'shop-new', label: 'New arrivals', href: '/category/new-arrival' },
        { id: 'shop-dress', label: 'Dress', href: '/category/dress' },
        { id: 'shop-offers', label: 'Offers', href: '/category/sale' },
      ],
    },
    {
      id: 'col-care',
      title: 'Customer care',
      links: [
        { id: 'care-track', label: 'Track order', href: '/track-order' },
        { id: 'care-orders', label: 'My orders', href: '/account/orders' },
        { id: 'care-wishlist', label: 'Wishlist', href: '/account/wishlist' },
        { id: 'care-call', label: 'Call support', href: `tel:${brandConfig.phone}` },
      ],
    },
    {
      id: 'col-account',
      title: 'My account',
      links: [
        { id: 'acc-dash', label: 'Dashboard', href: '/account' },
        { id: 'acc-profile', label: 'Profile', href: '/account/profile' },
        { id: 'acc-addr', label: 'Addresses', href: '/account/addresses' },
        { id: 'acc-admin', label: 'Admin', href: '/admin/login' },
      ],
    },
  ]
}

export function getDefaultFooterSettingsInput(): FooterSettingsInput {
  return {
    aboutText: `${brandConfig.tagline}. Authentic cosmetics, trendy fashion and premium lifestyle products — delivered nationwide.`,
    address: brandConfig.address,
    phone: brandConfig.phone,
    email: brandConfig.email,
    columns: getDefaultFooterColumns(),
  }
}

export function createEmptyFooterLink(): FooterLink {
  return {
    id: `link-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    label: '',
    href: '/',
  }
}

export function createEmptyFooterColumn(): FooterColumn {
  return {
    id: `col-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: 'New column',
    links: [createEmptyFooterLink()],
  }
}
