import { Sparkles } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/features/auth/auth-session'
import { cn } from '@/lib/utils'

export function FloatingAILauncher() {
  const { can } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  if (!can('ai.access')) return null
  if (location.pathname.startsWith('/ai')) return null

  return (
    <button
      type="button"
      aria-label="Open Mahi AI Studio"
      onClick={() => navigate('/ai/dashboard')}
      className={cn(
        'fixed z-40 grid h-12 w-12 place-items-center rounded-full shadow-lg transition',
        'bottom-24 right-4 lg:bottom-8',
        'bg-primary text-white hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
      )}
    >
      <Sparkles className="h-5 w-5" aria-hidden />
    </button>
  )
}