import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Loader2, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'
import { toastRpcError } from '@/lib/errors/rpc-error'
import { heroSideService } from '../services/hero-side.service'
import {
  useHeroSideSettings,
  useHeroSideSettingsMutations,
} from '../hooks/useHeroSideSettings'
import type { HeroSidePromoInput, HeroSideVariant } from '../types/hero-side.types'
import { resolveWebsiteMediaUrl } from '../repositories/hero.repository'
import { ColorField } from './ColorField'

const STYLE_OPTIONS: {
  value: HeroSideVariant
  title: string
  hint: string
}[] = [
  {
    value: 'image',
    title: 'Full image',
    hint: 'Text is inside the artwork — no extra button overlay',
  },
  {
    value: 'overlay-hot',
    title: 'Filled button',
    hint: 'Title + solid “See Now” button (Hot Selling)',
  },
  {
    value: 'overlay-new',
    title: 'Outlined button',
    hint: 'Gold title + bordered “See Now” button (New Arrivals)',
  },
]

function SideStylePreview({
  variant,
  selected,
  onSelect,
}: {
  variant: HeroSideVariant
  selected: boolean
  onSelect: () => void
}) {
  const meta = STYLE_OPTIONS.find((o) => o.value === variant)!

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        'rounded-xl border p-3 text-left transition',
        selected
          ? 'border-[var(--sf-primary)] bg-[var(--sf-primary-soft)]/50 ring-2 ring-[var(--sf-primary)]/30'
          : 'border-[var(--sf-border)] bg-white hover:border-[var(--sf-primary)]/50',
      )}
    >
      <div className="relative mb-2 flex h-20 items-center justify-center overflow-hidden rounded-lg bg-[#4A0E1A]">
        {variant === 'image' ? (
          <div className="absolute inset-0 bg-gradient-to-r from-pink-100 via-white to-pink-50">
            <p className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-bold uppercase tracking-wide text-[#C2185B]">
              Free shipping
            </p>
          </div>
        ) : null}
        {variant === 'overlay-hot' ? (
          <div className="flex flex-col items-center gap-1.5 px-2 text-center">
            <p className="text-[10px] font-bold uppercase tracking-wide text-white">Hot Selling</p>
            <span
              className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[9px] font-bold text-[#2D070F]"
              style={{
                background: 'linear-gradient(135deg, #F8D580 0%, #D4AF37 48%, #BB9546 100%)',
              }}
            >
              See Now →
            </span>
          </div>
        ) : null}
        {variant === 'overlay-new' ? (
          <div className="flex flex-col items-center gap-1 px-2 text-center">
            <p className="text-[10px] font-bold uppercase tracking-wide text-[#F3D77C]">
              New Arrivals
            </p>
            <span className="text-[8px] text-white/80">Fresh picks</span>
            <span className="inline-flex items-center rounded-full border border-[#D4AF37] bg-[#4A0E1A]/85 px-2.5 py-0.5 text-[9px] font-bold text-white">
              See Now →
            </span>
          </div>
        ) : null}
      </div>
      <p className="text-sm font-medium text-[var(--sf-ink)]">{meta.title}</p>
      <p className="mt-0.5 text-[11px] text-[var(--sf-muted)]">{meta.hint}</p>
    </button>
  )
}

function PromoImageField({
  label,
  path,
  promoId,
  kind,
  onUploaded,
}: {
  label: string
  path: string
  promoId: string
  kind: 'desktop' | 'mobile'
  onUploaded: (path: string) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const preview = path ? resolveWebsiteMediaUrl(path) : null

  const handleFile = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    setUploading(true)
    try {
      const { optimizePublicImageFile } = await import('@/lib/images/optimize-public-image')
      const optimized = await optimizePublicImageFile(
        file,
        kind === 'mobile' ? 'mobileHero' : 'promoBanner',
      )
      const next = await heroSideService.uploadImage(promoId, optimized.file, kind)
      URL.revokeObjectURL(optimized.previewUrl)
      onUploaded(next)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-[var(--sf-ink)]">{label}</p>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        className={cn(
          'relative flex w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-[var(--sf-border)] bg-[var(--sf-primary-soft)]/40 transition hover:border-[var(--sf-primary)]',
          'aspect-[16/7]',
        )}
      >
        {preview ? (
          <img src={preview} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="flex flex-col items-center gap-2 text-sm text-[var(--sf-muted)]">
            {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
            {uploading ? 'Uploading…' : 'Upload image'}
          </span>
        )}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        className="hidden"
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
    </div>
  )
}

export function HeroSidePromosEditor() {
  const { data, isLoading, isError } = useHeroSideSettings()
  const { save } = useHeroSideSettingsMutations()
  const { toast } = useToast()
  const [promos, setPromos] = useState<HeroSidePromoInput[]>([])
  const [dirty, setDirty] = useState(false)

  useEffect(() => {
    if (!data) return
    setPromos(
      data.promos.map((p) => ({
        id: p.id,
        title: p.title,
        subtitle: p.subtitle,
        ctaLabel: p.ctaLabel,
        linkUrl: p.linkUrl,
        imagePath: p.imagePath,
        mobileImagePath: p.mobileImagePath,
        variant: p.variant,
        titleColor: p.titleColor,
        subtitleColor: p.subtitleColor,
        buttonBgColor: p.buttonBgColor,
        buttonTextColor: p.buttonTextColor,
        buttonBorderColor: p.buttonBorderColor,
      })),
    )
    setDirty(false)
  }, [data])

  const updatePromo = (index: number, patch: Partial<HeroSidePromoInput>) => {
    setPromos((prev) => prev.map((p, i) => (i === index ? { ...p, ...patch } : p)))
    setDirty(true)
  }

  const handleSave = async () => {
    try {
      await save.mutateAsync({ promos })
      setDirty(false)
      toast('Side banners saved', 'success')
    } catch (e) {
      toastRpcError(toast, e, 'Save failed')
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-40 w-full rounded-2xl" />
        ))}
      </div>
    )
  }

  if (isError) {
    return (
      <p className="rounded-2xl border border-dashed border-[var(--sf-border)] p-8 text-center text-sm text-[var(--sf-muted)]">
        Could not load side banners. Apply the latest migration and try again.
      </p>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-serif text-xl text-[var(--sf-ink)]">Side banners</h3>
          <p className="mt-1 text-sm text-[var(--sf-muted)]">
            The three stacked cards beside the main carousel (Free Shipping, Hot Selling, New
            Arrivals).
          </p>
        </div>
        <Button
          type="button"
          className="rounded-full"
          disabled={!dirty || save.isPending}
          onClick={() => void handleSave()}
        >
          <Save className="h-4 w-4" />
          {save.isPending ? 'Saving…' : 'Save side banners'}
        </Button>
      </div>

      <div className="space-y-4">
        {promos.map((promo, index) => (
          <div
            key={promo.id}
            className="space-y-4 rounded-2xl border border-[var(--sf-border)] bg-white p-5"
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--sf-muted)]">
              Banner {index + 1}
            </p>
            <div className="grid gap-4 lg:grid-cols-2">
              <PromoImageField
                label="Banner image"
                path={promo.imagePath ?? ''}
                promoId={promo.id}
                kind="desktop"
                onUploaded={(path) => updatePromo(index, { imagePath: path })}
              />
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label>Title</Label>
                    <Input
                      className="mt-1"
                      value={promo.title}
                      onChange={(e) => updatePromo(index, { title: e.target.value })}
                    />
                  </div>
                  <ColorField
                    label="Title"
                    value={promo.titleColor ?? '#FFFFFF'}
                    onChange={(next) => updatePromo(index, { titleColor: next })}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label>Subtitle / details</Label>
                    <Input
                      className="mt-1"
                      value={promo.subtitle ?? ''}
                      onChange={(e) => updatePromo(index, { subtitle: e.target.value })}
                      placeholder="Optional line under the title"
                    />
                  </div>
                  <ColorField
                    label="Subtitle / details"
                    value={promo.subtitleColor ?? '#FFFFFF'}
                    onChange={(next) => updatePromo(index, { subtitleColor: next })}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label>Button label</Label>
                    <Input
                      className="mt-1"
                      value={promo.ctaLabel ?? ''}
                      onChange={(e) => updatePromo(index, { ctaLabel: e.target.value })}
                      placeholder="See Now (leave empty for image-only)"
                    />
                  </div>
                  <ColorField
                    label="Button label"
                    value={promo.buttonTextColor ?? '#2D070F'}
                    onChange={(next) => updatePromo(index, { buttonTextColor: next })}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <ColorField
                    label="Button"
                    hint="Button background"
                    value={promo.buttonBgColor ?? '#D4AF37'}
                    onChange={(next) => updatePromo(index, { buttonBgColor: next })}
                  />
                  <ColorField
                    label="Button border"
                    hint="Used for outlined button style"
                    value={promo.buttonBorderColor ?? '#D4AF37'}
                    onChange={(next) => updatePromo(index, { buttonBorderColor: next })}
                  />
                </div>
                <div>
                  <Label>Link URL</Label>
                  <Input
                    className="mt-1"
                    value={promo.linkUrl}
                    onChange={(e) => updatePromo(index, { linkUrl: e.target.value })}
                    placeholder="/shop or /category/new-arrival"
                  />
                </div>
                <div>
                  <Label>Button / layout style</Label>
                  <p className="mt-0.5 text-[11px] text-[var(--sf-muted)]">
                    Pick a style — preview shows how the button looks on the site.
                  </p>
                  <div className="mt-2 grid gap-2 sm:grid-cols-3">
                    {STYLE_OPTIONS.map((opt) => (
                      <SideStylePreview
                        key={opt.value}
                        variant={opt.value}
                        selected={promo.variant === opt.value}
                        onSelect={() => updatePromo(index, { variant: opt.value })}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
