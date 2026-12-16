import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/components/ui/toast'
import { isValidBdPhone, normalizeBdPhone } from '@/lib/phone-utils'
import { useAccount } from './account.context'

export function AccountRegisterPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { register, isAuthenticating, session } = useAccount()
  const { toast } = useToast()

  const [username, setUsername] = useState('')
  const [phone, setPhone] = useState(params.get('phone') ?? '')
  const [email, setEmail] = useState(params.get('email') ?? '')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  const passwordHint = useMemo(() => {
    if (password.length === 0) return 'Minimum 6 characters. Longer passwords are safer.'
    if (password.length < 6) return 'Too short — need at least 6 characters.'
    if (password.length < 10) return 'Accepted. Consider a longer password for stronger security.'
    return 'Strong length — good choice.'
  }, [password])

  useEffect(() => {
    if (session) navigate('/account', { replace: true })
  }, [session, navigate])

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitted(true)

    if (username.trim().length < 2) {
      toast('Username is required', 'error')
      return
    }
    if (!isValidBdPhone(phone)) {
      toast('Enter a valid Bangladesh phone number', 'error')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      toast('Enter a valid email address', 'error')
      return
    }
    if (password.length < 6) {
      toast('Password must be at least 6 characters', 'error')
      return
    }
    if (password !== confirm) {
      toast('Confirm password does not match', 'error')
      return
    }

    try {
      await register({
        username: username.trim(),
        phone: normalizeBdPhone(phone) ?? phone,
        email: email.trim().toLowerCase(),
        password,
      })
      toast('Account created successfully')
      navigate('/account', { replace: true })
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Registration failed', 'error')
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-8 sm:px-6 sm:py-12">
      <div className="overflow-hidden rounded-3xl border border-[#22171C]/8 bg-white shadow-sm">
        <div className="bg-gradient-to-br from-[#22171C] to-[#2a2a2a] px-6 py-8 text-white sm:px-8">
          <h1 className="font-serif text-3xl">Create Account</h1>
          <p className="mt-2 text-sm text-white/70">
            Set your username, contact details, and password. Email OTP verification is not required
            in this version.
          </p>
        </div>

        <form onSubmit={onSubmit} className="space-y-4 p-6 sm:p-8">
          <div>
            <Label htmlFor="reg-username">Username</Label>
            <Input
              id="reg-username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="mt-1.5 rounded-xl"
              autoComplete="nickname"
            />
            {submitted && username.trim().length < 2 && (
              <p className="mt-1 text-xs text-[#FF3F7F]">Username is required</p>
            )}
          </div>

          <div>
            <Label htmlFor="reg-phone">Phone Number</Label>
            <Input
              id="reg-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="01XXXXXXXXX"
              className="mt-1.5 rounded-xl"
              autoComplete="tel"
            />
            {submitted && !isValidBdPhone(phone) && (
              <p className="mt-1 text-xs text-[#FF3F7F]">Valid Bangladesh phone required</p>
            )}
          </div>

          <div>
            <Label htmlFor="reg-email">Email Address</Label>
            <Input
              id="reg-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 rounded-xl"
              autoComplete="email"
            />
          </div>

          <div>
            <Label htmlFor="reg-password">Password</Label>
            <div className="relative mt-1.5">
              <Input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="rounded-xl pr-12"
                autoComplete="new-password"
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
            <p className="mt-1 text-xs text-[#6B7280]">{passwordHint}</p>
          </div>

          <div>
            <Label htmlFor="reg-confirm">Confirm Password</Label>
            <div className="relative mt-1.5">
              <Input
                id="reg-confirm"
                type={showConfirm ? 'text' : 'password'}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="rounded-xl pr-12"
                autoComplete="new-password"
              />
              <button
                type="button"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7280]"
                onClick={() => setShowConfirm((v) => !v)}
                aria-label={showConfirm ? 'Hide password' : 'Show password'}
              >
                {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {submitted && password !== confirm && (
              <p className="mt-1 text-xs text-[#FF3F7F]">Passwords do not match</p>
            )}
          </div>

          <Button type="submit" className="w-full rounded-full" disabled={isAuthenticating}>
            {isAuthenticating ? 'Creating account…' : 'Create Account'}
          </Button>

          <p className="text-center text-sm text-[#6B7280]">
            Already registered?{' '}
            <Link to="/account" className="font-medium text-[#FF3F7F] hover:underline">
              Find your account
            </Link>
          </p>
        </form>
      </div>
    </div>
  )
}
