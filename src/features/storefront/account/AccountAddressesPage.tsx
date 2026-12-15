import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MapPin, Plus, Star, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'
import { useAccount } from './account.context'
import {
  addAddress,
  deleteAddress,
  listAddresses,
  updateAddress,
} from './account.service'
import type { AddressLabel, SavedAddress } from './account.types'
import { Skeleton } from '@/components/ui/skeleton'

const LABELS: AddressLabel[] = ['Home', 'Office', 'Other']

const emptyForm = (): Omit<SavedAddress, 'id'> => ({
  fullName: '',
  phone: '',
  district: '',
  area: '',
  address: '',
  label: 'Home',
  isDefault: false,
})

export function AccountAddressesPage() {
  const { session } = useAccount()
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const { data: addresses = [], isLoading } = useQuery({
    queryKey: ['account', 'addresses', session?.authUserId],
    queryFn: listAddresses,
    enabled: Boolean(session?.authUserId),
  })

  const [editingId, setEditingId] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(emptyForm())

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ['account', 'addresses', session?.authUserId] })

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editingId) return updateAddress(editingId, form)
      return addAddress(form)
    },
    onSuccess: async () => {
      await invalidate()
      setShowForm(false)
      setEditingId(null)
      toast(editingId ? 'Address updated' : 'Address added')
    },
    onError: (e: Error) => toast(e.message || 'Could not save address', 'error'),
  })

  const openCreate = () => {
    setEditingId(null)
    setForm({
      ...emptyForm(),
      fullName: session?.name ?? '',
      phone: session?.phone ?? '',
      district: session?.district ?? '',
      address: session?.address ?? '',
      isDefault: addresses.length === 0,
    })
    setShowForm(true)
  }

  const openEdit = (addr: SavedAddress) => {
    setEditingId(addr.id)
    setForm({ ...addr })
    setShowForm(true)
  }

  const handleSave = () => {
    if (!form.fullName || !form.phone || !form.address || !form.district) {
      toast('Please fill all required fields', 'error')
      return
    }
    saveMutation.mutate()
  }

  const handleDelete = async (id: string) => {
    try {
      await deleteAddress(id)
      await invalidate()
      toast('Address removed')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not delete address', 'error')
    }
  }

  const handleSetDefault = async (id: string) => {
    try {
      await updateAddress(id, { isDefault: true })
      await invalidate()
      toast('Default address updated')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not update default', 'error')
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#22171C]/8 bg-white p-5 shadow-sm sm:p-6">
        <div>
          <h2 className="font-serif text-2xl text-[#22171C]">Saved Addresses</h2>
          <p className="mt-1 text-sm text-[#6B7280]">Manage delivery locations for faster checkout</p>
        </div>
        <Button onClick={openCreate} className="rounded-full">
          <Plus className="mr-1.5 h-4 w-4" />
          Add Address
        </Button>
      </div>

      {isLoading ? (
        <Skeleton className="h-40 rounded-3xl" />
      ) : addresses.length === 0 && !showForm ? (
        <div className="rounded-3xl border border-[#22171C]/8 bg-white p-8 text-center text-sm text-[#6B7280]">
          No saved addresses yet.
        </div>
      ) : (
        <ul className="space-y-3">
          {addresses.map((addr) => (
            <li
              key={addr.id}
              className="rounded-3xl border border-[#22171C]/8 bg-white p-5 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-[#FF3F7F]" />
                  <span className="text-xs font-bold uppercase tracking-[0.15em] text-[#6B7280]">
                    {addr.label}
                    {addr.isDefault ? ' · Default' : ''}
                  </span>
                </div>
                <div className="flex gap-2">
                  {!addr.isDefault && (
                    <button
                      type="button"
                      className="rounded-full border border-[#22171C]/10 p-2 text-[#6B7280] hover:text-[#FF3F7F]"
                      onClick={() => void handleSetDefault(addr.id)}
                      aria-label="Set default"
                    >
                      <Star className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    className="rounded-full border border-[#22171C]/10 p-2 text-[#6B7280] hover:text-[#FF3F7F]"
                    onClick={() => void handleDelete(addr.id)}
                    aria-label="Delete address"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <p className="mt-3 text-sm font-medium text-[#22171C]">{addr.fullName}</p>
              <p className="mt-1 text-sm text-[#6B7280]">{addr.phone}</p>
              <p className="mt-1 text-sm text-[#6B7280]">{addr.address}</p>
              <p className="text-sm text-[#6B7280]">
                {addr.area}, {addr.district}
              </p>
              <Button
                type="button"
                variant="outline"
                className="mt-3 rounded-full"
                onClick={() => openEdit(addr)}
              >
                Edit
              </Button>
            </li>
          ))}
        </ul>
      )}

      {showForm && (
        <div className="space-y-3 rounded-3xl border border-[#22171C]/8 bg-white p-5 shadow-sm sm:p-6">
          <h3 className="font-serif text-xl text-[#22171C]">
            {editingId ? 'Edit Address' : 'Add Address'}
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label>Full Name</Label>
              <Input
                className="mt-1.5 rounded-xl"
                value={form.fullName}
                onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
              />
            </div>
            <div>
              <Label>Phone</Label>
              <Input
                className="mt-1.5 rounded-xl"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              />
            </div>
            <div>
              <Label>District</Label>
              <Input
                className="mt-1.5 rounded-xl"
                value={form.district}
                onChange={(e) => setForm((f) => ({ ...f, district: e.target.value }))}
              />
            </div>
            <div>
              <Label>Area</Label>
              <Input
                className="mt-1.5 rounded-xl"
                value={form.area}
                onChange={(e) => setForm((f) => ({ ...f, area: e.target.value }))}
              />
            </div>
            <div className="sm:col-span-2">
              <Label>Address</Label>
              <Input
                className="mt-1.5 rounded-xl"
                value={form.address}
                onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              />
            </div>
            <div className="sm:col-span-2">
              <Label>Label</Label>
              <div className="mt-2 flex gap-2">
                {LABELS.map((label) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, label }))}
                    className={cn(
                      'rounded-full px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.12em]',
                      form.label === label
                        ? 'bg-[#22171C] text-white'
                        : 'border border-[#22171C]/10 text-[#6B7280]',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-[#22171C] sm:col-span-2">
              <input
                type="checkbox"
                checked={form.isDefault}
                onChange={(e) => setForm((f) => ({ ...f, isDefault: e.target.checked }))}
              />
              Set as default address
            </label>
          </div>
          <div className="flex gap-2">
            <Button className="rounded-full" onClick={handleSave} disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Saving…' : 'Save Address'}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="rounded-full"
              onClick={() => setShowForm(false)}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
