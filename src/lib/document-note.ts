/**
 * Notes on migrated records carry internal import tags, e.g.
 *   "AmarSolution purchase 187572; products=1; PARTIAL_DETAIL_AVAILABLE (header only)"
 *   "AMAR-COL:123", "AMAR-SP:45", "AMAR-LEDGER:customer:…", "AMAR_MASTER_20261211 source_id=…"
 * They are for staff/data audits only and must never appear on customer- or
 * supplier-facing documents (invoices, receipts, PDFs). Real notes are kept.
 */
const SYSTEM_NOTE_LINE =
  /^\s*(AmarSolution\b|AMAR[-_:])|PARTIAL_DETAIL_AVAILABLE|FULL_DETAIL_AVAILABLE|MISSING_AMAR_DATA|ITEMS_SOURCE_404|PENDING_LEDGER_SUMMARY_ONLY/i

export function cleanDocumentNote(note: string | null | undefined): string {
  if (!note) return ''
  return note
    .split(/\r?\n/)
    .filter((line) => line.trim() && !SYSTEM_NOTE_LINE.test(line))
    .join('\n')
    .trim()
}
