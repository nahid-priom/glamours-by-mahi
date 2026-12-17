import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router-dom'
import { EnvConfigGate } from '@/components/errors/EnvConfigGate'
import { ToastProvider } from '@/components/ui/toast'
import { queryClient } from './query-client'
import { router } from './router'

export function App() {
  return (
    <EnvConfigGate>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </QueryClientProvider>
    </EnvConfigGate>
  )
}
