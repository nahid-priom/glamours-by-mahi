import type { RouteObject } from 'react-router-dom'
import { Navigate } from 'react-router-dom'
import { PermissionRoute } from '@/app/guards/PermissionRoute'
import {
  AIDashboardPage,
  AILibraryPage,
  AIModelsPage,
  AIPublic50Page,
  AISettingsPage,
  AIStudioPage,
  AITrainingPage,
  AIUsagePage,
  AILayout,
  withSuspense,
} from './lazy'

export const aiRoutes: RouteObject = {
  path: '/ai',
  children: [
    {
      path: 'login',
      element: <Navigate to="/admin/login?returnTo=/ai/dashboard" replace />,
    },
    {
      element: <PermissionRoute permission="ai.access" />,
      children: [
        { index: true, element: <Navigate to="dashboard" replace /> },
        {
          element: withSuspense(AILayout),
          children: [
            { path: 'dashboard', element: withSuspense(AIDashboardPage) },
            { path: 'studio', element: withSuspense(AIStudioPage) },
            { path: 'library', element: withSuspense(AILibraryPage) },
            { path: 'public-50', element: withSuspense(AIPublic50Page) },
            { path: 'training', element: withSuspense(AITrainingPage) },
            { path: 'models', element: withSuspense(AIModelsPage) },
            { path: 'usage', element: withSuspense(AIUsagePage) },
            { path: 'settings', element: withSuspense(AISettingsPage) },
          ],
        },
      ],
    },
  ],
}