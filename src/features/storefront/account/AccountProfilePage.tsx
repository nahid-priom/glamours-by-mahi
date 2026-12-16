import { useEffect, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/components/ui/toast'
import { useAccount } from './account.context'
import { profileCompletion, syncProfile } from './account.service'
import { toastRpcError } from '@/lib/errors/rpc-error'

const profileSchema = z.object({
  name: z.string().min(2, 'Username is required'),
  phone: z.string().min(11, 'Valid phone required'),
  email: z.string().email('Invalid email'),
  district: z.string().optional(),
  address: z.string().optional(),
})

type ProfileForm = z.infer<typeof profileSchema>

export function AccountProfilePage() {
  const { session, updateSession } = useAccount()
  const { toast } = useToast()

  const form = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: session?.name ?? '',
      phone: session?.phone ?? '',
      email: session?.email ?? '',
      district: session?.district ?? '',
      address: session?.address ?? '',
    },
  })

  useEffect(() => {
    if (!session) return
    form.reset({
      name: session.name ?? '',
      phone: session.phone ?? '',
      email: session.email ?? '',
      district: session.district ?? '',
      address: session.address ?? '',
    })
  }, [session, form])

  const completion = useMemo(() => profileCompletion(session), [session])

  const onSubmit = async (data: ProfileForm) => {
    try {
      const next = await syncProfile({
        name: data.name,
        district: data.district,
        address: data.address,
      })
      updateSession(next)
      toast('Profile saved successfully')
    } catch (e) {
      toastRpcError(toast, e, 'Failed to save profile')
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-3xl border border-[#22171C]/8 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="font-serif text-2xl text-[#22171C]">My Profile</h2>
        <p className="mt-1 text-sm text-[#6B7280]">Your website account details</p>

        <div className="mt-5">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-[0.15em] text-[#6B7280]">
            <span>Profile completion</span>
            <span className="text-[#22171C]">{completion}%</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#FFF9FB]">
            <div
              className="h-full rounded-full bg-[#FF3F7F] transition-all duration-500"
              style={{ width: `${completion}%` }}
            />
          </div>
        </div>

        {session?.customerCode && (
          <p className="mt-4 text-xs text-[#6B7280]">
            Customer code: <span className="font-mono text-[#22171C]">{session.customerCode}</span>
          </p>
        )}
      </div>

      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="space-y-4 rounded-3xl border border-[#22171C]/8 bg-white p-5 shadow-sm sm:p-6"
      >
        <div>
          <Label htmlFor="name">Username</Label>
          <Input id="name" {...form.register('name')} className="mt-1.5 rounded-xl" />
          {form.formState.errors.name && (
            <p className="mt-1 text-xs text-[#FF3F7F]">{form.formState.errors.name.message}</p>
          )}
        </div>

        <div>
          <Label htmlFor="phone">Phone</Label>
          <Input id="phone" {...form.register('phone')} className="mt-1.5 rounded-xl" disabled />
          <p className="mt-1 text-xs text-[#6B7280]">Phone changes require additional verification</p>
        </div>

        <div>
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" {...form.register('email')} className="mt-1.5 rounded-xl" disabled />
          <p className="mt-1 text-xs text-[#6B7280]">Email changes require additional verification</p>
        </div>

        <div>
          <Label htmlFor="district">District</Label>
          <Input id="district" {...form.register('district')} className="mt-1.5 rounded-xl" />
        </div>

        <div>
          <Label htmlFor="address">Full Address</Label>
          <Input id="address" {...form.register('address')} className="mt-1.5 rounded-xl" />
        </div>

        {session?.linkStatus !== 'linked' && (
          <p className="rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Profile updates apply to your website account only until historical ERP linking is
            verified.
          </p>
        )}

        <Button type="submit" className="rounded-full" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? 'Saving…' : 'Save Changes'}
        </Button>
      </form>
    </div>
  )
}
