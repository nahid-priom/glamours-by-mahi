import heroDesktop from '@mahi-assets/banners/desktop/mahi-hero-desktop-1920x640.png'
import heroRoyalDesktop from '@mahi-assets/banners/desktop/mahi-hero-royal-alternative-desktop-1920x640.png'
import heroBrandBanner from '@mahi-assets/image/mahi-hero-desktop.png'
import heroMainBanner from '@mahi-assets/image/hero-main-banner-full.png'
import heroLuxuryBanner from '@mahi-assets/image/hero-luxury-banner.png'
import heroSlideProductsA from '@mahi-assets/image/hero-slide-products-a.jpg'
import heroSlideProductsB from '@mahi-assets/image/hero-slide-products-b.jpg'
import heroSlideLuxury from '@mahi-assets/image/hero-slide-luxury.jpg'
import freeShippingDesktop from '@mahi-assets/banners/desktop/mahi-free-shipping-desktop-1500x300.png'
import hotSellingDesktop from '@mahi-assets/banners/desktop/mahi-hot-selling-desktop-1500x300-illustrative.png'
import newArrivalsDesktop from '@mahi-assets/banners/desktop/mahi-new-arrivals-desktop-1500x300-illustrative.png'
import showroomDesktop from '@mahi-assets/banners/desktop/mahi-showroom-offer-desktop-1920x480-illustrative.png'
import heroMobile from '@mahi-assets/banners/mobile/mahi-hero-mobile-1320x480.png'
import freeShippingMobile from '@mahi-assets/banners/mobile/mahi-free-shipping-mobile-1080x480.png'
import hotSellingMobile from '@mahi-assets/banners/mobile/mahi-hot-selling-mobile-1080x480-illustrative.png'
import newArrivalsMobile from '@mahi-assets/banners/mobile/mahi-new-arrivals-mobile-1080x480-illustrative.png'

import dermaCare from '@mahi-assets/icons/category/derma-care.png'
import stoneConsult from '@mahi-assets/icons/category/stone-consult.png'
import wholesale from '@mahi-assets/icons/category/wholesale.png'
import preOrder from '@mahi-assets/icons/category/pre-order.png'
import liveOffer from '@mahi-assets/icons/category/live-offer.png'
import specialOffer from '@mahi-assets/icons/category/special-offer.png'
import newArrivalsIcon from '@mahi-assets/icons/category/new-arrivals.png'
import bestSellingIcon from '@mahi-assets/icons/category/best-selling.png'
import customerTalk from '@mahi-assets/icons/category/customer-talk.png'
import homeIcon from '@mahi-assets/icons/ui/home.svg'
import shopIcon from '@mahi-assets/icons/ui/cart.svg'

import goldCrown from '@mahi-assets/decorative/gold-crown.png'
import goldRibbon from '@mahi-assets/decorative/gold-ribbon.png'
import pinkFlower from '@mahi-assets/decorative/pink-flower.png'
import goldDivider from '@mahi-assets/decorative/gold-divider.png'
import burgundySilk from '@mahi-assets/decorative/burgundy-silk-corner.png'
import softBlushBg from '@mahi-assets/decorative/soft-blush-background-1920x1080.png'
import royalBurgundyBg from '@mahi-assets/decorative/royal-burgundy-background-1920x1080.png'

export const mahiBanners = {
  heroDesktop,
  heroRoyalDesktop,
  heroBrandBanner,
  heroMainBanner,
  heroLuxuryBanner,
  heroSlideProductsA,
  heroSlideProductsB,
  heroSlideLuxury,
  freeShippingDesktop,
  hotSellingDesktop,
  newArrivalsDesktop,
  showroomDesktop,
  heroMobile,
  freeShippingMobile,
  hotSellingMobile,
  newArrivalsMobile,
} as const

export const mahiCategoryIcons = {
  dermaCare,
  stoneConsult,
  wholesale,
  preOrder,
  liveOffer,
  specialOffer,
  newArrivals: newArrivalsIcon,
  bestSelling: bestSellingIcon,
  customerTalk,
} as const

export const mahiDecor = {
  goldCrown,
  goldRibbon,
  pinkFlower,
  goldDivider,
  burgundySilk,
  softBlushBg,
  royalBurgundyBg,
} as const

/** Fixed links always shown before custom POS navbar links */
export const HEADER_FIXED_NAV_PATHS = ['/', '/shop'] as const

/** Top icon navigation under header — matches desktop reference */
export const HEADER_NAV_LINKS = [
  { label: 'Home', to: '/', icon: homeIcon },
  { label: 'Shop', to: '/shop', icon: shopIcon },
  { label: 'Derma Care', to: '/shop?q=derma', icon: dermaCare },
  { label: 'Stone Consult', to: '/shop?q=stone', icon: stoneConsult },
  { label: 'Wholesale', to: '/shop?q=wholesale', icon: wholesale },
  { label: 'Pre Order', to: '/shop?q=pre-order', icon: preOrder },
  { label: 'Live Offer', to: '/shop?q=offer', icon: liveOffer },
  { label: 'New Arrivals', to: '/category/new-arrival', icon: newArrivalsIcon },
  { label: 'Best Selling', to: '/category/best-seller', icon: bestSellingIcon },
] as const

/** Soft pink category pills under hero — 6 items like the reference */
export const HOME_QUICK_LINKS = [
  { label: 'Derma Care', to: '/shop?q=derma', icon: dermaCare },
  { label: 'Stone Consult', to: '/shop?q=stone', icon: stoneConsult },
  { label: 'Wholesale', to: '/shop?q=wholesale', icon: wholesale },
  { label: 'Pre Order', to: '/shop?q=pre-order', icon: preOrder },
  { label: 'Live Offer', to: '/shop?q=offer', icon: liveOffer },
  { label: 'New Arrivals', to: '/category/new-arrival', icon: newArrivalsIcon },
] as const

export const HOME_SIDE_PROMOS = [
  {
    id: 'free-shipping',
    title: 'Free Shipping',
    to: '/shop',
    image: freeShippingDesktop,
    mobileImage: freeShippingMobile,
    variant: 'image' as const,
  },
  {
    id: 'hot-selling',
    title: 'Hot Selling Items',
    cta: 'See Now',
    to: '/category/best-seller',
    image: heroSlideProductsA,
    mobileImage: heroSlideProductsA,
    variant: 'overlay-hot' as const,
  },
  {
    id: 'new-arrivals',
    title: 'New Arrivals',
    cta: 'See Now',
    to: '/category/new-arrival',
    image: heroSlideProductsB,
    mobileImage: heroSlideProductsB,
    variant: 'overlay-new' as const,
  },
] as const
