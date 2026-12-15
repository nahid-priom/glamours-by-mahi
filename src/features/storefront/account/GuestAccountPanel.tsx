import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Lock, Mail, Phone, Search, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useToast } from '@/components/ui/toast'
import { isValidBdPhone, normalizeBdPhone } from '@/lib/phone-utils'
import { lookupAuthAccount } from './account.service'
import { useAccount } from './account.context'

function detectIdentifier(raw: string): 'phone' | 'email' | 'invalid' {
  const value = raw.trim()
  if (!value) return 'invalid'
  if (value.includes('@')) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? 'email' : 'invalid'
  }
  return isValidBdPhone(value) ? 'phone' : 'invalid'
}

export function GuestAccountPanel() {
  const { login, isAuthenticating } = useAccount()
  const { toast } = useToast()
  const navigate = useNavigate()

  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [step, setStep] = useState<'identify' | 'login'>('identify')
  const [lookingUp, setLookingUp] = useState(false)

  const kind = useMemo(() => detectIdentifier(identifier), [identifier])
  const busy = lookingUp || isAuthenticating

  const handleContinue = async (e: React.FormEvent) => {
    e.preventDefault()
    if (kind === 'invalid') {
      toast('Enter a valid phone number or email address', 'error')
      return
    }

    setLookingUp(true)
    try {
      const normalized =
        kind === 'phone' ? (normalizeBdPhone(identifier) ?? identifier.trim()) : identifier.trim()
      const result = await lookupAuthAccount(normalized)

      if (result.has_account) {
        setIdentifier(normalized)
        setStep('login')
        return
      }

      const params = new URLSearchParams()
      if (result.identifier_kind === 'phone') params.set('phone', normalized)
      else params.set('email', normalized)
      navigate(`/account/register?${params.toString()}`)
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not check account', 'error')
    } finally {
      setLookingUp(false)
    }
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (password.length < 6) {
      toast('Password must be at least 6 characters', 'error')
      return
    }
    try {
      await login(identifier, password)
      toast('Welcome back!')
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Login failed', 'error')
    }
  }

  return (
    <div className="mx-auto max-w-lg">
      <div className="overflow-hidden rounded-3xl border border-[#22171C]/8 bg-white shadow-sm">
        <div className="bg-gradient-to-br from-[#22171C] to-[#2a2a2a] px-6 py-8 text-white sm:px-8">
          <div className="inline-flex rounded-2xl bg-white/10 p-2.5">
            <Sparkles className="h-5 w-5" />
          </div>
          <h1 className="mt-4 font-serif text-3xl">Find Your Account</h1>
          <p className="mt-2 text-sm text-white/70">
            Enter your phone number or email to sign in or create your website account.
          </p>
        </div>

        {step === 'identify' ? (
          <form onSubmit={handleContinue} className="space-y-4 p-6 sm:p-8">
            <div>
              <label
                htmlFor="account-identifier"
                className="text-xs font-semibold uppercase tracking-[0.2em] text-[#6B7280]"
              >
                Phone Number or Email
              </label>
              <div className="relative mt-2">
                {kind === 'email' ? (
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
                ) : (
                  <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
                )}
                <Input
                  id="account-identifier"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="01XXXXXXXXX or you@email.com"
                  className="rounded-full pl-10"
                  autoComplete="username"
                />
              </div>
            </div>

            <Button type="submit" className="w-full rounded-full" disabled={busy}>
              {lookingUp ? 'Checking…' : 'Continue'}
            </Button>

            <p className="text-center text-sm text-[#6B7280]">
              New here?{' '}
              <Link to="/account/register" className="font-medium text-[#FF3F7F] hover:underline">
                Create an account
              </Link>
            </p>

            <Link
              to="/track-order"
              className="flex w-full items-center justify-center gap-2 rounded-full border border-[#22171C]/10 py-3 text-sm font-medium text-[#22171C] transition hover:border-[#22171C]/25"
            >
              <Search className="h-4 w-4" />
              Track Order
            </Link>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="space-y-4 p-6 sm:p-8">
            <div className="rounded-2xl border border-[#22171C]/8 bg-[#FFF9FB]/60 px-4 py-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#6B7280]">
                Signing in as
              </p>
              <p className="mt-1 text-sm font-medium text-[#22171C]">{identifier}</p>
              <button
                type="button"
                className="mt-2 text-xs font-semibold text-[#FF3F7F] hover:underline"
                onClick={() => {
                  setStep('identify')
                  setPassword('')
                }}
              >
                Change
              </button>
            </div>

            <div>
              <label
                htmlFor="account-password"
                className="text-xs font-semibold uppercase tracking-[0.2em] text-[#6B7280]"
              >
                Password
              </label>
              <div className="relative mt-2">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
                <Input
                  id="account-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="rounded-full pl-10 pr-12"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7280]"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <Button type="submit" className="w-full rounded-full" disabled={busy}>
              {isAuthenticating ? 'Signing in…' : 'Login'}
            </Button>

            <p className="text-center text-xs text-[#6B7280]">
              Password recovery requires an approved phone OTP provider (not configured).
            </p>
          </form>
        )}
      </div>
    </div>
  )
}
