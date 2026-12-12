import type { RouteObject } from 'react-router-dom'
import { Navigate } from 'react-router-dom'
import { PermissionRoute } from '@/app/guards/PermissionRoute'
import {
  DataResetSettingsPage,
  HeroSlideEditorPage,
  HeroSlidePreviewPage,
  HeroSideBannersPage,
  SettingsPage,
  StoresPage,
  WebsiteContactTabPage,
  WebsiteHomepageTabPage,
  WebsiteSeoTabPage,
  WebsiteSettingsPage,
  WebsiteSocialTabPage,
  FooterSettingsPage,
  NavbarSettingsPage,
  MediaCenterPage,
  withSuspense,
} from './lazy'

export const settingsRoutes: RouteObject[] = [
  {
    element: <PermissionRoute permission="settings.manage" />,
    children: [{ path: '/settings', element: withSuspense(SettingsPage) }],
  },
  {
    element: <PermissionRoute permission={['audit.read', 'administration.activity.read']} />,
    children: [{ path: '/activity-logs', element: <Navigate to="/administration/activity" replace /> }],
  },
  {
    element: (
      <PermissionRoute
        permission={[
          'website.hero.read',
          'website.manage',
          'website.read',
          'settings.manage',
        ]}
      />
    ),
    children: [
      { path: '/settings/website', element: withSuspense(WebsiteSettingsPage) },
      { path: '/settings/website/navbar', element: withSuspense(NavbarSettingsPage) },
      { path: '/settings/website/homepage', element: withSuspense(WebsiteHomepageTabPage) },
      { path: '/settings/website/media', element: withSuspense(MediaCenterPage) },
      { path: '/settings/website/footer', element: withSuspense(FooterSettingsPage) },
      { path: '/settings/website/seo', element: withSuspense(WebsiteSeoTabPage) },
      { path: '/settings/website/social', element: withSuspense(WebsiteSocialTabPage) },
      { path: '/settings/website/contact', element: withSuspense(WebsiteContactTabPage) },
      { path: '/settings/website/hero/new', element: withSuspense(HeroSlideEditorPage) },
      { path: '/settings/website/hero/side-banners', element: withSuspense(HeroSideBannersPage) },
      { path: '/settings/website/hero/:id/preview', element: withSuspense(HeroSlidePreviewPage) },
      { path: '/settings/website/hero/:id', element: withSuspense(HeroSlideEditorPage) },
    ],
  },
  {
    element: <PermissionRoute permission="settings.data_reset" />,
    children: [{ path: '/settings/data-reset', element: withSuspense(DataResetSettingsPage) }],
  },
  {
    element: <PermissionRoute permission={['stores.read', 'stores.manage', 'settings.manage']} />,
    children: [{ path: '/stores', element: withSuspense(StoresPage) }],
  },
]
