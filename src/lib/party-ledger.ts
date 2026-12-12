const LABELS: Record<string, string> = {
  sale_invoice: 'Sale invoice',
  sale_payment: 'Sale payment',
  sale_due: 'Sale due',
  collection: 'Collection',
  return_credit: 'Return credit',
  refund: 'Refund',
  reversal: 'Reversal',
  adjustment: 'Adjustment',
  opening: 'Opening balance',
  purchase_invoice: 'Purchase invoice',
  purchase_payment: 'Purchase payment',
  purchase_due: 'Purchase due',
  payment: 'Supplier payment',
  supplier_payment: 'Supplier payment',
  amar_customer_ledger: 'Imported ledger',
  amar_supplier_ledger: 'Imported ledger',
  AMAR_MASTER: 'Opening balance',
  amar_master: 'Opening balance',
}

const MIGRATION_NOTE_RE = /\b(amar_customer_ledger|amar_supplier_ledger|AMAR-MASTER|AMAR_MASTER|amar_)\b/i

export function partyLedgerEntryLabel(entryType: string): string {
  const key = entryType?.trim() ?? ''
  if (LABELS[key]) return LABELS[key]
  if (MIGRATION_NOTE_RE.test(key)) return 'Imported ledger'
  return key.replace(/_/g, ' ')
}

/** Strip technical migration markers from user-facing notes. */
export function sanitizePartyLedgerNote(notes: string | null | undefined): string | null {
  if (!notes?.trim()) return null
  const cleaned = notes
    .replace(/\bamar_customer_ledger\b/gi, '')
    .replace(/\bamar_supplier_ledger\b/gi, '')
    .replace(/\bAMAR-MASTER\b/gi, '')
    .replace(/\bAMAR_MASTER\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
  return cleaned || null
}

/** Safe display name when migrated party name is empty or punctuation-only. */
export function displayPartyName(
  name: string | null | undefined,
  kind: 'customer' | 'supplier' = 'customer',
): string {
  const raw = (name ?? '').trim()
  if (!raw || /^[\s,.;:\-_/\\|]+$/.test(raw)) {
    return kind === 'supplier' ? 'Unnamed Supplier' : 'Unnamed Customer'
  }
  return raw
}
