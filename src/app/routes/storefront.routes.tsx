import type { RouteObject } from 'react-router-dom'
import { PageContentFallback } from '@/features/storefront/components/PageContentFallback'
import { StorefrontLayout } from './lazy-layouts'
import {
  AccountAddressesPage,
  AccountOrdersPage,
  AccountOverviewPage,
  AccountPage,
  AccountProfilePage,
  AccountSecurityPage,
  AccountWishlistPage,
  CartPage,
  CategoryPage,
  CheckoutPage,
  BeautyGuideDetailPage,
  BeautyGuidesIndexPage,
  HomePage,
  OfflineFallbackPage,
  OrderSuccessPage,
  ProductDetailsPage,
  SearchPage,
  ShopPage,
  TrackOrderPage,
  withSuspense,
} from './lazy'

export const storefrontRoutes: RouteObject = {
  path: '/',
  element: withSuspense(StorefrontLayout, <></>),
  children: [
    { index: true, element: withSuspense(HomePage, <PageContentFallback />) },
    { path: 'shop', element: withSuspense(ShopPage, <PageContentFallback />) },
    {
      path: 'beauty-guides',
      element: withSuspense(BeautyGuidesIndexPage, <PageContentFallback />),
    },
    {
      path: 'beauty-guides/:guideId',
      element: withSuspense(BeautyGuideDetailPage, <PageContentFallback />),
    },
    { path: 'category/:slug', element: withSuspense(CategoryPage, <PageContentFallback />) },
    { path: 'product/:slug', element: withSuspense(ProductDetailsPage, <PageContentFallback />) },
    { path: 'cart', element: withSuspense(CartPage) },
    { path: 'checkout', element: withSuspense(CheckoutPage) },
    { path: 'order-success/:orderId', element: withSuspense(OrderSuccessPage) },
    { path: 'track-order', element: withSuspense(TrackOrderPage) },
    {
      path: 'account',
      element: withSuspense(AccountPage),
      children: [
        { index: true, element: withSuspense(AccountOverviewPage) },
        { path: 'register', element: withSuspense(AccountOverviewPage) },
        { path: 'orders', element: withSuspense(AccountOrdersPage) },
        { path: 'profile', element: withSuspense(AccountProfilePage) },
        { path: 'wishlist', element: withSuspense(AccountWishlistPage) },
        { path: 'addresses', element: withSuspense(AccountAddressesPage) },
        { path: 'security', element: withSuspense(AccountSecurityPage) },
      ],
    },
    { path: 'search', element: withSuspense(SearchPage, <PageContentFallback />) },
    { path: 'offline', element: withSuspense(OfflineFallbackPage) },
  ],
}
