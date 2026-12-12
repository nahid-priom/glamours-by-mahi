import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router-dom'
import { EnvConfigGate } from '@/components/errors/EnvConfigGate'
import { ToastProvider } from '@/components/ui/toast'
import { router } from './router'

function shouldRetryQuery(failureCount: number, error: unknown) {
  const message = String((error as { message?: string })?.message ?? error ?? '')
  if (/not authenticated|permission denied|42501|jwt|unauthorized|invalid/i.test(message)) {
    return false
  }
  return failureCount < 2
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 10 * 60_000,
      retry: shouldRetryQuery,
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
    },
    mutations: {
      retry: false,
    },
  },
})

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
