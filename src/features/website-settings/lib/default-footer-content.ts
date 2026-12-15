import { brandConfig } from '@/config/brand'
import { getAmarShowroomBranches } from '@/config/amar-branches'
import type {
  FooterColumn,
  FooterLink,
  FooterSettingsInput,
  FooterShowroom,
} from '../types/footer.types'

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

/**
 * Four retail showrooms under Head Office — Amar Branches 01–04 (IDs 969/1150/1530/1893).
 * Head Office is ERP-only and is not listed on the storefront.
 */
export function getDefaultFooterShowrooms(): FooterShowroom[] {
  return getAmarShowroomBranches().map((b) => ({
    id: `showroom-${b.code.toLowerCase()}`,
    name: b.displayName,
    subtitle: b.subtitle ?? '',
    address: b.address,
    phones: b.phones.length ? [...b.phones] : [brandConfig.phone],
    directionsUrl: b.directionsUrl,
  }))
}

export function getDefaultFooterSettingsInput(): FooterSettingsInput {
  return {
    aboutText: `${brandConfig.tagline}. Authentic cosmetics, trendy fashion and premium lifestyle products — delivered nationwide.`,
    address: brandConfig.address,
    phone: brandConfig.phone,
    email: brandConfig.email,
    facebookUrl: '',
    instagramUrl: '',
    whatsapp: brandConfig.phone,
    columns: getDefaultFooterColumns(),
    showrooms: getDefaultFooterShowrooms(),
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

export function createEmptyFooterShowroom(): FooterShowroom {
  return {
    id: `showroom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: 'Showroom',
    subtitle: '',
    address: '',
    phones: [''],
    directionsUrl: '',
  }
}
