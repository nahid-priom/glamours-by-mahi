import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { AuthSessionProvider, useAuth } from '@/features/auth/auth-session'
import { FullPageLoader } from '@/components/loading/FullPageLoader'

function GuardInner() {
  const { session, loading, profile } = useAuth()
  const location = useLocation()

  if (loading) {
    return <FullPageLoader label="Restoring session…" />
  }

  // Staff Auth only — never treat a website customer session as ERP access.
  if (!session) {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />
  }

  if (!profile || !profile.is_active) {
    return (
      <Navigate
        to="/admin/login"
        replace
        state={{
          from: location.pathname,
          reason: !profile ? 'no_staff_profile' : 'inactive',
        }}
      />
    )
  }

  return <Outlet />
}

/** Restores Supabase session before rendering protected admin routes. */
export function AdminAuthGuard() {
  return (
    <AuthSessionProvider>
      <GuardInner />
    </AuthSessionProvider>
  )
}
