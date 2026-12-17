/**
 * Optional documents (memo, receipt, bank slip, photo…) attached to a sale, purchase,
 * supplier payment or customer due collection.
 *
 * Table: public.transaction_documents · Bucket: transaction-documents (private)
 * Path:  {organization_id}/{entity_type}/{entity_id}/{timestamp}-{file name}
 */
import { supabase } from '@/lib/supabase/client'

export type TransactionDocumentEntity =
  | 'sale'
  | 'purchase'
  | 'supplier_payment'
  | 'customer_collection'

export type TransactionDocument = {
  id: string
  entity_type: TransactionDocumentEntity
  entity_id: string
  file_name: string
  file_path: string
  mime_type: string | null
  file_size: number | null
  created_at: string
}

const BUCKET = 'transaction-documents'
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024
export const DOCUMENT_ACCEPT =
  '.pdf,.jpg,.jpeg,.png,.webp,.heic,.doc,.docx,.xls,.xlsx,application/pdf,image/*'

const ALLOWED_EXT = /\.(pdf|jpe?g|png|webp|heic|docx?|xlsx?)$/i

export const transactionDocumentsKey = (entity: TransactionDocumentEntity, id: string) =>
  ['transaction-documents', entity, id] as const

/** Returns an error message for a file that cannot be uploaded, else null. */
export function validateDocumentFile(file: File): string | null {
  if (!ALLOWED_EXT.test(file.name)) return `${file.name}: only PDF, image, Word or Excel files`
  if (file.size > MAX_DOCUMENT_BYTES) return `${file.name}: larger than 10 MB`
  return null
}

// transaction_documents is newer than the generated DB types (src/types/database.ts).
const docsTable = () =>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (supabase as unknown as { from: (t: string) => any }).from('transaction_documents')

export async function listTransactionDocuments(
  entity: TransactionDocumentEntity,
  entityId: string,
): Promise<TransactionDocument[]> {
  const { data, error } = await docsTable()
    .select('id, entity_type, entity_id, file_name, file_path, mime_type, file_size, created_at')
    .eq('entity_type', entity)
    .eq('entity_id', entityId)
    .is('deleted_at', null)
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data ?? []) as unknown as TransactionDocument[]
}

export async function uploadTransactionDocument(
  entity: TransactionDocumentEntity,
  entityId: string,
  organizationId: string,
  file: File,
): Promise<void> {
  const invalid = validateDocumentFile(file)
  if (invalid) throw new Error(invalid)
  const safeName = file.name.replace(/[^\w.\-()+ ]/g, '_')
  const filePath = `${organizationId}/${entity}/${entityId}/${Date.now()}-${safeName}`
  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(filePath, file, { upsert: false, contentType: file.type || undefined })
  if (uploadError) throw uploadError

  const { error } = await docsTable().insert({
    organization_id: organizationId,
    entity_type: entity,
    entity_id: entityId,
    file_name: file.name,
    file_path: filePath,
    mime_type: file.type || null,
    file_size: file.size,
  } as never)
  if (error) {
    // Don't leave an orphan file behind when the row could not be saved.
    await supabase.storage.from(BUCKET).remove([filePath])
    throw error
  }
}

/**
 * Uploads files picked in a form after the transaction was saved.
 * Never throws: the transaction already exists, so failures are reported, not fatal.
 */
export async function uploadTransactionDocuments(
  entity: TransactionDocumentEntity,
  entityId: string,
  organizationId: string | null | undefined,
  files: File[],
): Promise<{ uploaded: number; failed: string[] }> {
  if (!files.length) return { uploaded: 0, failed: [] }
  if (!organizationId) return { uploaded: 0, failed: files.map((f) => f.name) }
  const failed: string[] = []
  let uploaded = 0
  for (const file of files) {
    try {
      await uploadTransactionDocument(entity, entityId, organizationId, file)
      uploaded += 1
    } catch (e) {
      console.error('Document upload failed', file.name, e)
      failed.push(file.name)
    }
  }
  return { uploaded, failed }
}

export async function deleteTransactionDocument(doc: TransactionDocument): Promise<void> {
  const { error } = await docsTable()
    .update({ deleted_at: new Date().toISOString() } as never)
    .eq('id', doc.id)
  if (error) throw error
  // Best effort: the row is already hidden even if the file stays.
  await supabase.storage.from(BUCKET).remove([doc.file_path])
}

/** Short-lived link to open / download a private document. */
export async function getTransactionDocumentUrl(doc: TransactionDocument, download = false) {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(doc.file_path, 60 * 10, download ? { download: doc.file_name } : undefined)
  if (error) throw error
  return data.signedUrl
}

export function formatFileSize(bytes: number | null | undefined) {
  if (!bytes) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
