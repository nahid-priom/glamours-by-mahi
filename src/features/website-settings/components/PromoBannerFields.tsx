import { useRef, useState } from 'react'
import { ImagePlus, Loader2, Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { optimizePublicImageFile } from '@/lib/images/optimize-public-image'
import { PUBLIC_IMAGE_ACCEPT } from '@/lib/images/public-image-policy'
import { homepageService } from '../services/homepage.service'
import { ShowHideButton } from './ShowHideButton'
import {
  MAX_PROMO_BANNERS,
  createEmptyPromoBanner,
  type HomepageSettingsInput,
  type PromoBannerItem,
} from '../types/homepage.types'

function BannerImageField({
  label,
  hint,
  path,
  kind,
  bannerId,
  aspectClass,
  onUploaded,
  onCleared,
}: {
  label: string
  hint: string
  path: string | null
  kind: 'desktop' | 'mobile'
  bannerId: string
  aspectClass: string
  onUploaded: (path: string) => void
  onCleared: () => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const preview = path ? homepageService.mediaUrl(path) : null

  const handleFile = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    setUploading(true)
    try {
      const optimized = await optimizePublicImageFile(
        file,
        kind === 'mobile' ? 'mobileHero' : 'promoBanner',
      )
      const nextPath = await homepageService.uploadPromoBanner(optimized.file, kind, bannerId)
      URL.revokeObjectURL(optimized.previewUrl)
      if (path) {
        try {
          await homepageService.removePromoBanner(path)
        } catch {
          /* best-effort cleanup */
        }
      }
      onUploaded(nextPath)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-[var(--sf-ink)]">{label}</p>
        <p className="text-[11px] text-[var(--sf-muted)]">{hint}</p>
      </div>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        className={cn(
          'relative flex w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-[var(--sf-border)] bg-[var(--sf-primary-soft)]/40 transition hover:border-[var(--sf-primary)]',
          aspectClass,
        )}
      >
        {preview ? (
          <img src={preview} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="flex flex-col items-center gap-2 text-sm text-[var(--sf-muted)]">
            {uploading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <ImagePlus className="h-5 w-5" />
            )}
            {uploading ? 'Uploading…' : 'Upload banner'}
          </span>
        )}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={PUBLIC_IMAGE_ACCEPT}
        className="hidden"
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />
      {preview ? (
        <button
          type="button"
          className="text-xs font-medium text-[var(--sf-muted)] hover:text-[var(--sf-primary)]"
          onClick={onCleared}
        >
          Remove image
        </button>
      ) : null}
      {error ? <p className="text-xs text-[var(--sf-danger,#D92D20)]">{error}</p> : null}
    </div>
  )
}

function BannerEditor({
  index,
  banner,
  onChange,
  onRemove,
}: {
  index: number
  banner: PromoBannerItem
  onChange: (next: PromoBannerItem) => void
  onRemove: () => void
}) {
  return (
    <div className="space-y-4 rounded-2xl border border-[var(--sf-border)] bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-[var(--sf-ink)]">Banner {index + 1}</p>
        <button
          type="button"
          onClick={onRemove}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[var(--sf-muted)] hover:bg-red-50 hover:text-red-600"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Remove
        </button>
      </div>

      <BannerImageField
        label="Desktop banner"
        hint="Wide / landscape"
        path={banner.desktopPath}
        kind="desktop"
        bannerId={banner.id}
        aspectClass="aspect-[4/1]"
        onUploaded={(path) => onChange({ ...banner, desktopPath: path })}
        onCleared={() => onChange({ ...banner, desktopPath: null })}
      />

      <BannerImageField
        label="Mobile banner (optional)"
        hint="Falls back to desktop"
        path={banner.mobilePath}
        kind="mobile"
        bannerId={banner.id}
        aspectClass="aspect-[16/9] max-w-[280px]"
        onUploaded={(path) => onChange({ ...banner, mobilePath: path })}
        onCleared={() => onChange({ ...banner, mobilePath: null })}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`promo-link-${banner.id}`}>Link URL</Label>
          <Input
            id={`promo-link-${banner.id}`}
            value={banner.linkUrl}
            onChange={(e) => onChange({ ...banner, linkUrl: e.target.value })}
            placeholder="/shop"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`promo-alt-${banner.id}`}>Alt text</Label>
          <Input
            id={`promo-alt-${banner.id}`}
            value={banner.alt}
            onChange={(e) => onChange({ ...banner, alt: e.target.value })}
            placeholder="Promotional banner"
          />
        </div>
      </div>
    </div>
  )
}

export function PromoBannerFields({
  form,
  setForm,
}: {
  form: HomepageSettingsInput
  setForm: (next: HomepageSettingsInput) => void
}) {
  const banners = form.promoBanners ?? []
  const canAdd = banners.length < MAX_PROMO_BANNERS

  const updateBanner = (index: number, next: PromoBannerItem) => {
    const promoBanners = banners.map((b, i) => (i === index ? next : b))
    setForm({ ...form, promoBanners })
  }

  const removeBanner = (index: number) => {
    const removed = banners[index]
    if (removed?.desktopPath) {
      void homepageService.removePromoBanner(removed.desktopPath).catch(() => undefined)
    }
    if (removed?.mobilePath) {
      void homepageService.removePromoBanner(removed.mobilePath).catch(() => undefined)
    }
    setForm({
      ...form,
      promoBanners: banners.filter((_, i) => i !== index),
    })
  }

  const addBanner = () => {
    if (!canAdd) return
    setForm({
      ...form,
      promoBanners: [...banners, createEmptyPromoBanner()],
    })
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[var(--sf-ink)]">Promo banner on homepage</p>
        <ShowHideButton
          showing={form.promoBannerEnabled}
          onToggle={() =>
            setForm({ ...form, promoBannerEnabled: !form.promoBannerEnabled })
          }
          showLabel="Show on site"
          hideLabel="Hide on site"
        />
      </div>

      <p className="text-sm text-[var(--sf-muted)]">
        সর্বোচ্চ {MAX_PROMO_BANNERS}টা ব্যানার অ্যাড করতে পারবেন। একের বেশি হলে homepage-এ
        slider হবে — নিচে ছোট circle dots দেখাবে।
      </p>

      {banners.map((banner, index) => (
        <BannerEditor
          key={banner.id}
          index={index}
          banner={banner}
          onChange={(next) => updateBanner(index, next)}
          onRemove={() => removeBanner(index)}
        />
      ))}

      {canAdd ? (
        <Button type="button" variant="outline" className="rounded-full" onClick={addBanner}>
          <Plus className="h-4 w-4" />
          Add banner ({banners.length}/{MAX_PROMO_BANNERS})
        </Button>
      ) : (
        <p className="text-xs text-[var(--sf-muted)]">
          Maximum {MAX_PROMO_BANNERS} banners reached.
        </p>
      )}
    </div>
  )
}
