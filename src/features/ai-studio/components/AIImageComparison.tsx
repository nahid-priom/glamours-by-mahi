import { AppImage } from '@/components/common/AppImage'
import { cn } from '@/lib/utils'

type Props = {
  originalUrl: string | null
  generatedUrl: string | null
  className?: string
}

export function AIImageComparison({ originalUrl, generatedUrl, className }: Props) {
  return (
    <div className={cn('grid gap-3 sm:grid-cols-2', className)}>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-[#6B7280] sm:col-span-2">
        Compare
      </p>
      <Frame label="Original" url={originalUrl} />
      <Frame label="Generated" url={generatedUrl} highlight />
    </div>
  )
}

function Frame({
  label,
  url,
  highlight,
}: {
  label: string
  url: string | null
  highlight?: boolean
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-[#374151]">{label}</p>
      <div
        className={cn(
          'relative aspect-[3/4] overflow-hidden rounded-lg border bg-slate-50',
          highlight ? 'border-primary/40 ring-1 ring-primary/15' : 'border-border',
        )}
      >
        {url ? (
          <AppImage src={url} alt={label} className="h-full w-full" aspectRatio="auto" />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-[#9CA3AF]">
            No preview
          </div>
        )}
      </div>
    </div>
  )
}