import { useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ImagePlus,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { homepageService } from '../services/homepage.service'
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
      const path = await homepageService.uploadBeautyGuideImage(file, guide.id)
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
        <label className="flex items-center gap-2 text-sm font-medium text-[var(--sf-ink)]">
          <input
            type="checkbox"
            checked={form.beautyGuideEnabled === true}
            onChange={(e) => setForm({ ...form, beautyGuideEnabled: e.target.checked })}
            className="h-4 w-4 rounded border-[var(--sf-border)]"
          />
          Show Beauty Guide on homepage
        </label>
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
              <button
                type="button"
                className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-[var(--sf-primary-soft)]/25"
                onClick={() => {
                  setOpenId(open ? null : guide.id)
                  setUploadError(null)
                }}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[var(--sf-ink)]">
                    {guide.headline || `Guide ${index + 1}`}
                  </p>
                  <p className="truncate text-xs text-[var(--sf-muted)]">
                    {guide.publishedAt || 'No date'}
                    {guide.imagePath ? ' · image set' : ' · no image'}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <span
                    role="button"
                    tabIndex={0}
                    className="rounded-lg border border-[var(--sf-border)] p-1.5"
                    onClick={(e) => {
                      e.stopPropagation()
                      moveGuide(index, -1)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        e.stopPropagation()
                        moveGuide(index, -1)
                      }
                    }}
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </span>
                  <span
                    role="button"
                    tabIndex={0}
                    className="rounded-lg border border-[var(--sf-border)] p-1.5"
                    onClick={(e) => {
                      e.stopPropagation()
                      moveGuide(index, 1)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        e.stopPropagation()
                        moveGuide(index, 1)
                      }
                    }}
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </span>
                  <ChevronDown
                    className={cn(
                      'h-4 w-4 text-[var(--sf-muted)] transition',
                      open && 'rotate-180',
                    )}
                  />
                </div>
              </button>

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
                      <Input
                        className="mt-1"
                        type="date"
                        value={guide.publishedAt?.slice(0, 10) || ''}
                        onChange={(e) =>
                          updateGuide(guide.id, { publishedAt: e.target.value })
                        }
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
