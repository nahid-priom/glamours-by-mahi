import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, ExternalLink, FileText, Image as ImageIcon, Loader2, Paperclip, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useToast } from '@/components/ui/toast'
import { useAuth } from '@/features/auth/auth-session'
import type { Permission } from '@/lib/permissions/catalog'
import { cn } from '@/lib/utils'
import {
  DOCUMENT_ACCEPT,
  deleteTransactionDocument,
  formatFileSize,
  getTransactionDocumentUrl,
  listTransactionDocuments,
  transactionDocumentsKey,
  uploadTransactionDocuments,
  validateDocumentFile,
  type TransactionDocument,
  type TransactionDocumentEntity,
} from '@/lib/documents/transaction-documents'

/** Same permission lists as can_write_transaction_documents() in the database. */
const WRITE_PERMISSIONS: Record<TransactionDocumentEntity, Permission[]> = {
  sale: ['pos.create', 'sales.update'],
  customer_collection: ['customer_due.collect', 'accounts.post', 'accounts.manage'],
  purchase: ['purchases.create'],
  supplier_payment: ['supplier_due.pay', 'purchases.pay', 'accounts.post', 'accounts.manage'],
}

function useDocuments(entity: TransactionDocumentEntity, entityId: string | null | undefined) {
  return useQuery({
    queryKey: transactionDocumentsKey(entity, entityId ?? ''),
    queryFn: () => listTransactionDocuments(entity, entityId!),
    enabled: Boolean(entityId),
  })
}

/** Documents attached to one transaction: open, download, add more, remove. */
export function TransactionDocumentsPanel({
  entity,
  entityId,
  title = 'Documents',
  className,
  bare = false,
}: {
  entity: TransactionDocumentEntity
  entityId: string
  title?: string
  className?: string
  /** Without the card frame and title (e.g. inside a dialog or tab). */
  bare?: boolean
}) {
  const { can, profile } = useAuth()
  const { toast } = useToast()
  const qc = useQueryClient()
  const inputRef = useRef<HTMLInputElement>(null)
  const [opening, setOpening] = useState<string | null>(null)
  const { data: docs = [], isLoading, error } = useDocuments(entity, entityId)
  const canWrite = can(WRITE_PERMISSIONS[entity])
  const key = transactionDocumentsKey(entity, entityId)

  const upload = useMutation({
    mutationFn: (files: File[]) =>
      uploadTransactionDocuments(entity, entityId, profile?.organization_id, files),
    onSuccess: async ({ uploaded, failed }) => {
      await qc.invalidateQueries({ queryKey: key })
      if (uploaded) toast(`${uploaded} document${uploaded === 1 ? '' : 's'} uploaded`)
      if (failed.length) toast(`Could not upload: ${failed.join(', ')}`, 'error')
    },
  })

  const remove = useMutation({
    mutationFn: deleteTransactionDocument,
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: key })
      toast('Document removed')
    },
    onError: () => toast('Could not remove the document', 'error'),
  })

  const open = async (doc: TransactionDocument, download: boolean) => {
    setOpening(doc.id + download)
    try {
      const url = await getTransactionDocumentUrl(doc, download)
      if (download) {
        const a = document.createElement('a')
        a.href = url
        a.download = doc.file_name
        a.click()
      } else {
        window.open(url, '_blank', 'noopener,noreferrer')
      }
    } catch {
      toast('Could not open the document', 'error')
    } finally {
      setOpening(null)
    }
  }

  const onPick = (list: FileList | null) => {
    const files = Array.from(list ?? []).filter((f) => {
      const invalid = validateDocumentFile(f)
      if (invalid) toast(invalid, 'error')
      return !invalid
    })
    if (files.length) upload.mutate(files)
    if (inputRef.current) inputRef.current.value = ''
  }

  const body = (
    <div className="space-y-2">
      {isLoading ? <p className="text-sm text-[#6B7280]">Loading documents…</p> : null}
      {error ? <p className="text-sm text-[#E11D48]">Could not load documents.</p> : null}
      {!isLoading && !error && docs.length === 0 ? (
        <p className="text-sm text-[#6B7280]">No documents uploaded.</p>
      ) : null}
      {docs.length ? (
        <ul className="divide-y divide-border rounded-xl border border-border bg-white">
          {docs.map((doc) => {
            const isImage = doc.mime_type?.startsWith('image/')
            const Icon = isImage ? ImageIcon : FileText
            return (
              <li key={doc.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                <Icon className="h-4 w-4 shrink-0 text-[#E11D48]" />
                <button
                  type="button"
                  className="min-w-0 flex-1 truncate text-left font-medium text-[#111827] hover:text-[#E11D48] hover:underline"
                  title={doc.file_name}
                  onClick={() => void open(doc, false)}
                >
                  {doc.file_name}
                </button>
                <span className="hidden shrink-0 text-xs text-[#9CA3AF] sm:inline">
                  {formatFileSize(doc.file_size)} · {new Date(doc.created_at).toLocaleDateString('en-GB')}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 w-7 p-0"
                  title="Open"
                  aria-label={`Open ${doc.file_name}`}
                  disabled={opening === doc.id + false}
                  onClick={() => void open(doc, false)}
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 w-7 p-0"
                  title="Download"
                  aria-label={`Download ${doc.file_name}`}
                  disabled={opening === doc.id + true}
                  onClick={() => void open(doc, true)}
                >
                  <Download className="h-3.5 w-3.5" />
                </Button>
                {canWrite ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 w-7 p-0 text-[#6B7280] hover:text-[#E11D48]"
                    title="Remove"
                    aria-label={`Remove ${doc.file_name}`}
                    disabled={remove.isPending}
                    onClick={() => {
                      if (confirm(`Remove “${doc.file_name}”?`)) remove.mutate(doc)
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : null}
      {canWrite ? (
        <>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={DOCUMENT_ACCEPT}
            className="hidden"
            onChange={(e) => onPick(e.target.files)}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={upload.isPending}
            onClick={() => inputRef.current?.click()}
          >
            {upload.isPending ? (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Paperclip className="mr-1.5 h-3.5 w-3.5" />
            )}
            {upload.isPending ? 'Uploading…' : 'Upload document'}
          </Button>
        </>
      ) : null}
    </div>
  )

  if (bare) return <div className={className}>{body}</div>

  return (
    <section className={cn('rounded-2xl border border-border bg-white p-4', className)}>
      <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-[#111827]">
        <Paperclip className="h-4 w-4 text-[#E11D48]" />
        {title}
        {docs.length ? <span className="text-xs font-normal text-[#9CA3AF]">({docs.length})</span> : null}
      </h2>
      {body}
    </section>
  )
}

/** Paperclip button for list rows; opens the documents of one transaction in a dialog. */
export function TransactionDocumentsButton({
  entity,
  entityId,
  title,
}: {
  entity: TransactionDocumentEntity
  entityId: string
  title: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="h-8 w-8 p-0"
        title="Documents"
        aria-label={`Documents for ${title}`}
        onClick={(e) => {
          e.stopPropagation()
          setOpen(true)
        }}
      >
        <Paperclip className="h-4 w-4" />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg" onClick={(e) => e.stopPropagation()}>
          <DialogHeader>
            <DialogTitle>Documents · {title}</DialogTitle>
          </DialogHeader>
          {open ? <TransactionDocumentsPanel entity={entity} entityId={entityId} bare /> : null}
        </DialogContent>
      </Dialog>
    </>
  )
}
