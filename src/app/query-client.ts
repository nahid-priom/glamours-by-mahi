import { QueryClient } from '@tanstack/react-query'

function shouldRetryQuery(failureCount: number, error: unknown) {
  const message = String((error as { message?: string })?.message ?? error ?? '')
  if (/not authenticated|permission denied|42501|jwt|unauthorized|invalid/i.test(message)) {
    return false
  }
  return failureCount < 2
}

/**
 * The app's single QueryClient. Lives in its own module so the storefront early boot
 * (started from main.tsx before React renders) can seed the same cache the pages read.
 */
export const queryClient = new QueryClient({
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
