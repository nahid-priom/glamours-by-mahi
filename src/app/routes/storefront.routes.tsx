import type { RouteObject } from 'react-router-dom'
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
  StorefrontLoader,
  TrackOrderPage,
  withSuspense,
} from './lazy'

export const storefrontRoutes: RouteObject = {
  path: '/',
  element: withSuspense(StorefrontLayout, <StorefrontLoader />),
  children: [
    { index: true, element: withSuspense(HomePage, <StorefrontLoader />) },
    { path: 'shop', element: withSuspense(ShopPage, <StorefrontLoader />) },
    {
      path: 'beauty-guides',
      element: withSuspense(BeautyGuidesIndexPage, <StorefrontLoader />),
    },
    {
      path: 'beauty-guides/:guideId',
      element: withSuspense(BeautyGuideDetailPage, <StorefrontLoader />),
    },
    { path: 'category/:slug', element: withSuspense(CategoryPage, <StorefrontLoader />) },
    { path: 'product/:slug', element: withSuspense(ProductDetailsPage, <StorefrontLoader />) },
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
    { path: 'search', element: withSuspense(SearchPage, <StorefrontLoader />) },
    { path: 'offline', element: withSuspense(OfflineFallbackPage) },
  ],
}
