import { useRef } from 'react'
import { FileText, Paperclip, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'
import {
  DOCUMENT_ACCEPT,
  formatFileSize,
  validateDocumentFile,
} from '@/lib/documents/transaction-documents'

/**
 * Optional "Documents" field for transaction forms. Files are only kept in the form;
 * the page uploads them after the transaction is saved (uploadTransactionDocuments).
 */
export function DocumentPicker({
  files,
  onChange,
  label = 'Documents (optional)',
  hint = 'Memo, receipt, bank slip or photo · PDF, image, Word, Excel · max 10 MB each',
  compact = false,
  className,
}: {
  files: File[]
  onChange: (files: File[]) => void
  label?: string
  hint?: string
  /** Small button only (for tight spaces such as the POS cart). */
  compact?: boolean
  className?: string
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const { toast } = useToast()

  const add = (list: FileList | null) => {
    if (!list?.length) return
    const next = [...files]
    for (const file of Array.from(list)) {
      const invalid = validateDocumentFile(file)
      if (invalid) {
        toast(invalid, 'error')
        continue
      }
      if (!next.some((f) => f.name === file.name && f.size === file.size)) next.push(file)
    }
    onChange(next)
    if (inputRef.current) inputRef.current.value = ''
  }

  const input = (
    <input
      ref={inputRef}
      type="file"
      multiple
      accept={DOCUMENT_ACCEPT}
      className="hidden"
      onChange={(e) => add(e.target.files)}
    />
  )

  const list = files.length ? (
    <ul className="space-y-1">
      {files.map((file, i) => (
        <li
          key={`${file.name}-${file.size}-${i}`}
          className="flex items-center gap-2 rounded-lg border border-border bg-white px-2 py-1 text-xs"
        >
          <FileText className="h-3.5 w-3.5 shrink-0 text-[#E11D48]" />
          <span className="min-w-0 flex-1 truncate" title={file.name}>
            {file.name}
          </span>
          <span className="shrink-0 text-[#9CA3AF]">{formatFileSize(file.size)}</span>
          <button
            type="button"
            className="shrink-0 rounded p-0.5 text-[#6B7280] hover:bg-slate-100 hover:text-[#E11D48]"
            aria-label={`Remove ${file.name}`}
            onClick={() => onChange(files.filter((_, j) => j !== i))}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </li>
      ))}
    </ul>
  ) : null

  if (compact) {
    return (
      <div className={cn('space-y-1.5', className)}>
        {input}
        {list}
      </div>
    )
  }

  return (
    <div className={cn('space-y-1.5', className)}>
      <p className="text-sm font-medium text-[#111827]">{label}</p>
      {input}
      <Button type="button" size="sm" variant="outline" onClick={() => inputRef.current?.click()}>
        <Paperclip className="mr-1.5 h-3.5 w-3.5" />
        {files.length ? 'Add more' : 'Attach files'}
      </Button>
      {hint ? <p className="text-[11px] text-[#9CA3AF]">{hint}</p> : null}
      {list}
    </div>
  )
}

/** Opens the hidden file input of a compact DocumentPicker from any button. */
export function openDocumentPicker(container: HTMLElement | null) {
  container?.querySelector<HTMLInputElement>('input[type="file"]')?.click()
}
