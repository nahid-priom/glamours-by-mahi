import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Loader2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AppImage } from '@/components/common/AppImage'
import { cn } from '@/lib/utils'
import {
  PRODUCT_IMAGE_ACCEPT,
  validateProductImageFile,
} from '@/features/products/repositories/catalog.repository'
import { navbarService } from '../services/navbar.service'

type Props = {
  linkId: string
  currentUrl?: string | null
  onUploaded: (next: { url: string; path: string | null } | null) => void
  className?: string
  disabled?: boolean
}

/**
 * Same UX/validation as ProductImageUploader — file pick, preview, upload, clear.
 */
export function NavbarLinkIconUploader({
  linkId,
  currentUrl,
  onUploaded,
  className,
  disabled,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<string | null>(currentUrl ?? null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setPreview(currentUrl ?? null)
  }, [currentUrl])

  async function onFile(file: File | null) {
    if (!file || disabled) return
    setError(null)

    const validationError = validateProductImageFile(file)
    if (validationError) {
      setError(validationError)
      return
    }

    setBusy(true)
    try {
      const { optimizePublicImageFile } = await import('@/lib/images/optimize-public-image')
      const optimized = await optimizePublicImageFile(file, 'logo')
      setPreview(optimized.previewUrl)
      const uploaded = await navbarService.uploadLinkIcon(linkId, optimized.file)
      setPreview(uploaded.url)
      onUploaded({ url: uploaded.url, path: uploaded.path })
      URL.revokeObjectURL(optimized.previewUrl)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed')
      setPreview(currentUrl ?? null)
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  return (
    <div className={cn('space-y-2', className)}>
      <div className="relative flex h-28 w-28 items-center justify-center overflow-hidden rounded-xl border border-dashed border-border bg-slate-50">
        {preview ? (
          <AppImage src={preview} alt="Nav link icon" className="h-full w-full" aspectRatio="square" />
        ) : (
          <ImagePlus className="h-8 w-8 text-[#9CA3AF]" />
        )}
        {busy ? (
          <div className="absolute inset-0 flex items-center justify-center bg-white/70">
            <Loader2 className="h-5 w-5 animate-spin text-[#E11D48]" />
          </div>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || busy}
          onClick={() => inputRef.current?.click()}
        >
          Upload image
        </Button>
        {preview ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={disabled || busy}
            onClick={() => {
              setPreview(null)
              setError(null)
              onUploaded(null)
            }}
          >
            <X className="mr-1 h-3.5 w-3.5" />
            Clear
          </Button>
        ) : null}
      </div>
      {error ? <p className="text-xs text-[#E11D48]">{error}</p> : null}
      <input
        ref={inputRef}
        type="file"
        accept={PRODUCT_IMAGE_ACCEPT}
        className="hidden"
        onChange={(e) => void onFile(e.target.files?.[0] ?? null)}
      />
    </div>
  )
}
