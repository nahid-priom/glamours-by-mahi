import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { Sparkles } from 'lucide-react'
import { brandConfig } from '@/config/brand'
import { BrandMark } from '@/components/brand/BrandMark'
import { PoweredByCodeBondhu } from '@/components/brand/PoweredByCodeBondhu'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PWAInstallButton } from '@/features/pwa/components/PWAInstallButton'
import { AuthSessionProvider, useAuth } from '@/features/auth/auth-session'
import { FullPageLoader } from '@/components/loading/FullPageLoader'

const schema = z.object({
  identifier: z.string().min(1, 'Enter username or email'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
})

type FormValues = z.infer<typeof schema>

function LoginForm() {
  const navigate = useNavigate()
  const location = useLocation()
  const { signIn, signOut, session, profile, loading } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const state = location.state as { from?: string; reason?: string } | null
  const from = state?.from ?? '/dashboard'
  const reason = state?.reason

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { identifier: '', password: '' },
  })

  useEffect(() => {
    if (loading) return
    // Staff JWT without an active profiles row must not bounce login ↔ ERP.
    if (reason === 'no_staff_profile' || reason === 'inactive') {
      if (session) void signOut()
      return
    }
    if (session && profile?.is_active) {
      navigate(from, { replace: true })
    }
  }, [loading, session, profile, reason, navigate, from, signOut])

  useEffect(() => {
    if (reason === 'no_staff_profile') {
      setError('Staff profile not found for this account. Contact an administrator.')
    } else if (reason === 'inactive') {
      setError('This staff account is inactive.')
    }
  }, [reason])

  if (loading) return <FullPageLoader label="Checking session…" />

  if (session && profile?.is_active && reason !== 'no_staff_profile' && reason !== 'inactive') {
    return <FullPageLoader label="Redirecting…" />
  }

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null)
    try {
      await signIn(values.identifier, values.password)
      navigate(from, { replace: true })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign-in failed')
    }
  })

  return (
    <div className="flex min-h-svh flex-col items-center justify-center bg-[#F8F6F2] px-4 py-8">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-[#111111]/8 bg-white shadow-sm">
        <div className="bg-[#111111] px-6 py-8 text-white">
          <div className="brand-gradient-border inline-flex rounded-2xl bg-[#E11D48] p-2.5">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="mt-4">
            <BrandMark variant="stacked" light animate />
          </div>
          <p className="mt-3 text-sm text-white/70">Retail ERP · Secure staff login</p>
          <p className="mt-1 text-xs text-white/50">{brandConfig.primaryLocation}</p>
        </div>
        <form onSubmit={onSubmit} className="space-y-4 p-6" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="identifier">Username or email</Label>
            <Input
              id="identifier"
              type="text"
              autoComplete="username"
              {...form.register('identifier')}
            />
            {form.formState.errors.identifier ? (
              <p className="text-xs text-[#E11D48]">{form.formState.errors.identifier.message}</p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              {...form.register('password')}
            />
            {form.formState.errors.password ? (
              <p className="text-xs text-[#E11D48]">{form.formState.errors.password.message}</p>
            ) : null}
          </div>
          {error ? <p className="text-xs text-[#E11D48]">{error}</p> : null}
          <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? 'Signing in…' : 'Sign in'}
          </Button>
          <div className="flex items-center justify-between pt-1">
            <Button variant="outline" className="rounded-full" type="button" asChild>
              <Link to="/">Visit Storefront</Link>
            </Button>
            <PWAInstallButton variant="menu" />
          </div>
          <p className="text-[11px] leading-relaxed text-[#9CA3AF]">
            Sign in with the username your Super Admin assigned, or with your email if you have one.
          </p>
        </form>
      </div>
      <PoweredByCodeBondhu className="mt-6" />
    </div>
  )
}

export function AdminLoginPage() {
  return (
    <AuthSessionProvider>
      <LoginForm />
    </AuthSessionProvider>
  )
}
