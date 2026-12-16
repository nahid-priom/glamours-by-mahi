import { Outlet, useLocation } from 'react-router-dom'
import { useAccount } from './account.context'
import { AccountSidebar, AccountMobileTabs } from './AccountSidebar'
import { GuestAccountPanel } from './GuestAccountPanel'
import { AccountRegisterPage } from './AccountRegisterPage'
import { Skeleton } from '@/components/ui/skeleton'

function AccountShell() {
  const { session, isLoading } = useAccount()
  const location = useLocation()
  const isRegister = location.pathname.startsWith('/account/register')

  if (isLoading) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12">
        <Skeleton className="h-64 rounded-3xl" />
      </div>
    )
  }

  if (!session && isRegister) {
    return <AccountRegisterPage />
  }

  if (!session) {
    return (
      <div className="min-h-[60vh] px-4 py-8 sm:px-6 sm:py-12">
        <GuestAccountPanel />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-4 sm:px-6 sm:py-8 lg:py-10">
      <div className="mb-6 lg:mb-8">
        <h1 className="font-serif text-3xl text-[var(--sf-ink)] sm:text-4xl">My Account</h1>
        <p className="mt-1 text-sm text-[var(--sf-muted)]">Manage orders, profile, and saved details</p>
      </div>

      <AccountMobileTabs />

      <div className="grid gap-6 lg:grid-cols-[280px_1fr] lg:gap-8">
        <AccountSidebar />
        <div className="min-w-0">
          <Outlet />
        </div>
      </div>
    </div>
  )
}

export function AccountLayout() {
  return <AccountShell />
}
