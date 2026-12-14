import { useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react'
import { AppDateField } from '@/components/date-picker'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { homepageService } from '../services/homepage.service'
import { ShowHideButton } from './ShowHideButton'
import {
  createEmptyBeautyGuide,
  type BeautyGuideItem,
  type HomepageSettingsInput,
} from '../types/homepage.types'

export function BeautyGuideFields({
  form,
  setForm,
}: {
  form: HomepageSettingsInput
  setForm: (next: HomepageSettingsInput) => void
}) {
  const guides = form.beautyGuides ?? []
  const [openId, setOpenId] = useState<string | null>(guides[0]?.id ?? null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)

  const updateGuide = (id: string, patch: Partial<BeautyGuideItem>) => {
    setForm({
      ...form,
      beautyGuides: guides.map((g) => (g.id === id ? { ...g, ...patch } : g)),
    })
  }

  const addGuide = () => {
    const next = createEmptyBeautyGuide()
    setForm({
      ...form,
      beautyGuideEnabled: true,
      beautyGuides: [...guides, next],
    })
    setOpenId(next.id)
  }

  const removeGuide = (id: string) => {
    const removed = guides.find((g) => g.id === id)
    if (removed?.imagePath) {
      void homepageService.removeBeautyGuideImage(removed.imagePath).catch(() => undefined)
    }
    const next = guides.filter((g) => g.id !== id)
    setForm({ ...form, beautyGuides: next })
    if (openId === id) setOpenId(next[0]?.id ?? null)
  }

  const moveGuide = (index: number, direction: -1 | 1) => {
    const target = index + direction
    if (target < 0 || target >= guides.length) return
    const next = [...guides]
    ;[next[index], next[target]] = [next[target], next[index]]
    setForm({ ...form, beautyGuides: next })
  }

  const handleUpload = async (guide: BeautyGuideItem, file: File | undefined) => {
    if (!file) return
    setUploadError(null)
    setUploading(true)
    try {
      const { optimizePublicImageFile } = await import('@/lib/images/optimize-public-image')
      const optimized = await optimizePublicImageFile(file, 'collection')
      const path = await homepageService.uploadBeautyGuideImage(optimized.file, guide.id)
      URL.revokeObjectURL(optimized.previewUrl)
      if (guide.imagePath) {
        try {
          await homepageService.removeBeautyGuideImage(guide.imagePath)
        } catch {
          /* best-effort */
        }
      }
      updateGuide(guide.id, { imagePath: path })
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-primary-soft)]/35 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-medium text-[var(--sf-ink)]">Beauty Guide on homepage</p>
          <ShowHideButton
            showing={form.beautyGuideEnabled === true}
            onToggle={() =>
              setForm({ ...form, beautyGuideEnabled: !form.beautyGuideEnabled })
            }
            showLabel="Show on site"
            hideLabel="Hide on site"
          />
        </div>
        <p className="mt-1 text-sm text-[var(--sf-muted)]">
          Guide কার্ডে image, headline, date দেখাবে। Details টেক্সট ক্লিক করলে আলাদা পেজে
          খুলবে। Add guide চাপলে টগল অটো অন হবে।
        </p>
      </div>

      {guides.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[var(--sf-border)] px-4 py-8 text-center text-sm text-[var(--sf-muted)]">
          No beauty guides yet.
        </p>
      ) : null}

      <div className="space-y-3">
        {guides.map((guide, index) => {
          const open = openId === guide.id
          const preview = guide.imagePath
            ? homepageService.mediaUrl(guide.imagePath)
            : null
          return (
            <div
              key={guide.id}
              className="overflow-hidden rounded-2xl border border-[var(--sf-border)] bg-white"
            >
              <div className="flex w-full items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[var(--sf-ink)]">
                    {guide.headline || `Guide ${index + 1}`}
                  </p>
                  <p className="truncate text-xs text-[var(--sf-muted)]">
                    {guide.publishedAt || 'No date'}
                    {guide.imagePath ? ' · image set' : ' · no image'}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    className="rounded-lg border border-[var(--sf-border)] p-1.5"
                    onClick={() => moveGuide(index, -1)}
                    aria-label="Move up"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    className="rounded-lg border border-[var(--sf-border)] p-1.5"
                    onClick={() => moveGuide(index, 1)}
                    aria-label="Move down"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <ShowHideButton
                    showing={open}
                    onToggle={() => {
                      setOpenId(open ? null : guide.id)
                      setUploadError(null)
                    }}
                    showLabel="Open"
                    hideLabel="Close"
                    size="sm"
                    withIcon={false}
                  />
                </div>
              </div>

              {open ? (
                <div className="space-y-4 border-t border-[var(--sf-border)] px-4 py-4">
                  <div className="flex justify-end">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:underline"
                      onClick={() => removeGuide(guide.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove guide
                    </button>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <Label>Headline</Label>
                      <Input
                        className="mt-1"
                        value={guide.headline}
                        onChange={(e) =>
                          updateGuide(guide.id, { headline: e.target.value })
                        }
                        placeholder="e.g. Vitamin C Serum: কেনার গাইড"
                      />
                    </div>
                    <div>
                      <Label>Date</Label>
                      <AppDateField
                        id={`beauty-guide-date-${guide.id}`}
                        className="mt-1"
                        value={guide.publishedAt?.slice(0, 10) || ''}
                        onChange={(ymd) =>
                          updateGuide(guide.id, { publishedAt: ymd })
                        }
                        clearable
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label>Cover image</Label>
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => fileRef.current?.click()}
                      className="relative flex aspect-[16/10] w-full max-w-md items-center justify-center overflow-hidden rounded-xl border border-dashed border-[var(--sf-border)] bg-[var(--sf-primary-soft)]/40"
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
                          {uploading ? 'Uploading…' : 'Upload image'}
                        </span>
                      )}
                    </button>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      className="hidden"
                      onChange={(e) => void handleUpload(guide, e.target.files?.[0])}
                    />
                    {preview ? (
                      <button
                        type="button"
                        className="text-xs font-medium text-[var(--sf-muted)] hover:text-[var(--sf-primary)]"
                        onClick={() => updateGuide(guide.id, { imagePath: null })}
                      >
                        Remove image
                      </button>
                    ) : null}
                    {uploadError ? (
                      <p className="text-xs text-[var(--sf-danger,#D92D20)]">{uploadError}</p>
                    ) : null}
                  </div>

                  <div>
                    <Label>Details</Label>
                    <textarea
                      className="mt-1 min-h-[140px] w-full rounded-xl border border-[var(--sf-border)] bg-white px-3 py-2 text-sm text-[var(--sf-ink)] outline-none focus:border-[var(--sf-primary)]"
                      value={guide.details}
                      onChange={(e) => updateGuide(guide.id, { details: e.target.value })}
                      placeholder="Full guide content — shown on the details page…"
                    />
                  </div>
                </div>
              ) : null}
            </div>
          )
        })}
      </div>

      <Button type="button" variant="outline" className="rounded-full" onClick={addGuide}>
        <Plus className="h-4 w-4" />
        Add guide
      </Button>
    </div>
  )
}
