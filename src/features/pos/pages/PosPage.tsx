import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { Paperclip, Pause, ShoppingCart, StickyNote, Tag } from 'lucide-react'
import { DocumentPicker, openDocumentPicker } from '@/components/documents/DocumentPicker'
import { uploadTransactionDocuments } from '@/lib/documents/transaction-documents'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/components/ui/toast'
import { MissingBranchAccountsNotice } from '@/components/payments/ResolvedPaymentAccountField'
import { useAuth } from '@/features/auth/auth-session'
import { formatBDT } from '@/lib/format'
import { useDebouncedValue } from '@/lib/hooks/use-debounced-value'
import { invalidateSaleCompletionCaches } from '@/lib/mutations/party-finance-cache'
import { queryKeys } from '@/lib/query/keys'
import { cn } from '@/lib/utils'
import type { AccountKind, FinancialAccountRow } from '@/features/accounting/repositories/simple-accounting.repository'
import { assertSaleReady, canAddQty } from '../cart-utils'
import {
  PosBarcodeInput,
  type PosBarcodeInputHandle,
} from '../components/PosBarcodeInput'
import { PosCartPanel } from '../components/PosCartPanel'
import { PosCustomerSelect } from '../components/PosCustomerSelect'
import {
  PosMobileCartBar,
  PosMobileCartSheet,
} from '../components/PosMobileCartSheet'
import {
  PosPostSalePreviewDialog,
  type CompletedSalePreview,
} from '../components/PosPostSalePreviewDialog'
import { PosProductCard } from '../components/PosProductCard'
import { PosProductPreviewDialog } from '../components/PosProductPreviewDialog'
import { usePosBarcodeLookup } from '../hooks/use-pos-barcode-lookup'
import {
  usePosCatalogue,
  usePosCategories,
  usePosFinancialAccounts,
} from '../hooks/use-pos-catalogue'
import {
  completeSale,
  deleteHeldSale,
  getHeldSaleForResume,
  saveHeldSale,
} from '../repositories/pos.repository'
import type { PosVariant } from '../types'
import { usePosCart } from '../use-pos-cart'
import { toastRpcError } from '@/lib/errors/rpc-error'
import { methodFromAccountKind } from '@/lib/payments/resolve-payment-account'

function playScanSuccess() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = 880
    gain.gain.value = 0.04
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08)
    osc.stop(ctx.currentTime + 0.09)
    window.setTimeout(() => void ctx.close(), 120)
  } catch {
    /* non-blocking */
  }
}

export function PosPage() {
  const { activeBranchId, profile, can } = useAuth()
  const { toast } = useToast()
  const qc = useQueryClient()
  const cart = usePosCart()
  const barcodeRef = useRef<PosBarcodeInputHandle>(null)
  const clientTxnKeyRef = useRef(crypto.randomUUID())
  const resumedHeldSaleIdRef = useRef<string | null>(null)
  const restoreCartRef = useRef(cart.restore)
  restoreCartRef.current = cart.restore
  const [searchParams, setSearchParams] = useSearchParams()
  const resumeId = searchParams.get('resume')

  // POS requires an explicit branch — never org-wide "All Branches" and never a silent default.
  const branchId = activeBranchId
  const canDiscount = can('pos.discount')
  const canReadCustomers = can('customers.read')
  const canCreateCustomers = can('customers.manage')

  const [busy, setBusy] = useState(false)
  const [mobileCartOpen, setMobileCartOpen] = useState(false)
  const [noteOpen, setNoteOpen] = useState(false)
  /** Optional documents for the sale being rung up; uploaded once the sale is saved. */
  const [saleDocuments, setSaleDocuments] = useState<File[]>([])
  /** Selected financial account id, or `null` for Due / Credit. */
  const [payAccountId, setPayAccountId] = useState<string | null>(null)
  const payAccountDefaultedRef = useRef(false)
  const [payAmount, setPayAmount] = useState('')
  const [completedPreview, setCompletedPreview] = useState<CompletedSalePreview | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [productPreview, setProductPreview] = useState<PosVariant | null>(null)
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [catalogSearch, setCatalogSearch] = useState('')
  const debouncedCatalogSearch = useDebouncedValue(catalogSearch, 300)
  const previewTriggerRef = useRef<HTMLElement | null>(null)

  const categoryIdParam = categoryFilter === 'all' ? null : categoryFilter
  const catalogue = usePosCatalogue(branchId, debouncedCatalogSearch, categoryIdParam)
  const categoriesQuery = usePosCategories(Boolean(branchId))
  const { lookup, loading: scanLoading } = usePosBarcodeLookup(branchId)
  const accountsQuery = usePosFinancialAccounts(branchId)

  const variants = useMemo(
    () => catalogue.data?.pages.flatMap((p) => p.items) ?? [],
    [catalogue.data],
  )

  const categories = useMemo(() => {
    const fromRpc = categoriesQuery.data ?? []
    if (fromRpc.length > 0) return [...fromRpc].sort((a, b) => a.name.localeCompare(b.name))
    // Fallback: categories seen on loaded pages
    const map = new Map<string, string>()
    for (const v of variants) {
      if (v.categoryId && v.categoryName) map.set(v.categoryId, v.categoryName)
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [categoriesQuery.data, variants])

  // RPC already filters saleable available > 0; keep a defensive client guard only.
  const visibleVariants = useMemo(
    () => variants.filter((v) => v.availableStock > 0),
    [variants],
  )

  const posAccounts = useMemo((): FinancialAccountRow[] => {
    return (accountsQuery.data ?? []).map((a) => ({
      id: a.id,
      name: a.name,
      account_kind: (a.account_kind as AccountKind) ?? 'other',
      branch_id: a.branch_id ?? null,
      opening_balance: 0,
      current_balance: 0,
      is_default: Boolean(a.is_default),
      is_active: true,
      chart_account_id: null,
    }))
  }, [accountsQuery.data])

  useEffect(() => {
    if (!branchId || !resumeId) return

    let cancelled = false
    void (async () => {
      setBusy(true)
      try {
        const restored = await getHeldSaleForResume(resumeId, branchId)
        if (cancelled) return
        restoreCartRef.current(restored)
        resumedHeldSaleIdRef.current = restored.heldSaleId
        toast('Held cart restored')
        setSearchParams({}, { replace: true })
        setMobileCartOpen(true)
      } catch (e) {
        if (!cancelled) {
          toastRpcError(toast, e, 'Could not restore held sale')
          setSearchParams({}, { replace: true })
        }
      } finally {
        if (!cancelled) setBusy(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [branchId, resumeId, toast, setSearchParams])

  useEffect(() => {
    if (accountsQuery.isLoading) return
    if (!payAccountDefaultedRef.current) {
      // Visible default only — never invent accounts[0].
      const def = posAccounts.find((a) => a.is_default)
      setPayAccountId(def?.id ?? null)
      payAccountDefaultedRef.current = true
      return
    }
    if (payAccountId !== null && !posAccounts.some((a) => a.id === payAccountId)) {
      setPayAccountId(null)
    }
  }, [accountsQuery.isLoading, posAccounts, payAccountId])

  const refocusBarcode = useCallback(() => {
    barcodeRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!mobileCartOpen) refocusBarcode()
  }, [mobileCartOpen, refocusBarcode])

  const tryAddVariant = useCallback(
    (variant: PosVariant): 'added' | 'stock' => {
      const existing = cart.state.lines.find((l) => l.variantId === variant.variantId)
      if (existing ? !canAddQty(existing, 1) : variant.availableStock <= 0) {
        return 'stock'
      }
      cart.addVariant(variant, 1)
      return 'added'
    },
    [cart],
  )

  /** Single shared cart-add path used by the card button, preview and barcode scanner. */
  const addProductToCart = useCallback(
    (variant: PosVariant, opts?: { refocus?: boolean }): 'added' | 'stock' => {
      const existingQty =
        cart.state.lines.find((l) => l.variantId === variant.variantId)?.qty ?? 0
      const outcome = tryAddVariant(variant)
      if (outcome === 'stock') {
        toast('Stock limit reached', 'error')
        return 'stock'
      }
      const nextQty = Math.min(existingQty + 1, variant.availableStock)
      toast(`${variant.productName} · qty ${nextQty}`)
      if (opts?.refocus) refocusBarcode()
      return 'added'
    },
    [cart.state.lines, tryAddVariant, toast, refocusBarcode],
  )

  const openProductPreview = useCallback((variant: PosVariant, trigger: HTMLElement | null) => {
    previewTriggerRef.current = trigger
    setProductPreview(variant)
  }, [])

  const previewInCartQty = useMemo(() => {
    if (!productPreview) return 0
    return cart.state.lines.find((l) => l.variantId === productPreview.variantId)?.qty ?? 0
  }, [productPreview, cart.state.lines])

  const handleScan = useCallback(
    async (code: string) => {
      if (!branchId) return
      const result = await lookup(code)

      if (result.status === 'empty') {
        refocusBarcode()
        return
      }

      if (result.status === 'not_found') {
        toast('Product not found', 'error')
        barcodeRef.current?.setValue(result.code)
        barcodeRef.current?.focusAndSelect()
        return
      }

      if (result.status === 'out_of_stock') {
        toast('Out of stock', 'error')
        barcodeRef.current?.setValue(result.variant.barcode ?? code)
        barcodeRef.current?.focusAndSelect()
        return
      }

      const existingQty =
        cart.state.lines.find((l) => l.variantId === result.variant.variantId)?.qty ?? 0
      const outcome = tryAddVariant(result.variant)
      if (outcome === 'stock') {
        toast('Out of stock', 'error')
        barcodeRef.current?.setValue(result.variant.barcode ?? code)
        barcodeRef.current?.focusAndSelect()
        return
      }

      const nextQty = Math.min(existingQty + 1, result.variant.availableStock)
      playScanSuccess()
      toast(`${result.variant.productName} · qty ${nextQty}`)
      barcodeRef.current?.clear()
      refocusBarcode()
    },
    [branchId, lookup, tryAddVariant, cart.state.lines, toast, refocusBarcode],
  )

  const withFocus = useCallback(
    <T extends unknown[]>(fn: (...args: T) => void) =>
      (...args: T) => {
        fn(...args)
        refocusBarcode()
      },
    [refocusBarcode],
  )

  const remainingDue = cart.totals.due

  /** Keep the typed amount within [0, remaining due] — never allow overpayment. */
  const clampPayAmount = useCallback(
    (raw: string): string => {
      if (raw === '') return ''
      const n = Number(raw)
      if (!Number.isFinite(n) || n < 0) return ''
      if (n > remainingDue) return String(remainingDue)
      return raw
    },
    [remainingDue],
  )

  const addPayment = () => {
    const amount = Math.min(Number(payAmount), remainingDue)
    if (!(amount > 0)) {
      toast('Enter a valid payment amount', 'error')
      return
    }
    if (payAccountId === null) {
      if (cart.state.payments.some((p) => /due|credit|receivable/i.test(p.method))) {
        toast('Due / Credit can only be added once', 'error')
        return
      }
      cart.setPayments([...cart.state.payments, { method: 'due', amount }])
    } else {
      if (cart.state.payments.some((p) => p.financialAccountId === payAccountId)) {
        toast('This account is already added', 'error')
        return
      }
      const account = posAccounts.find((a) => a.id === payAccountId)
      if (!account) {
        toast('Select a payment account', 'error')
        return
      }
      cart.setPayments([
        ...cart.state.payments,
        {
          method: methodFromAccountKind(account.account_kind),
          amount,
          financialAccountId: account.id,
        },
      ])
    }
    setPayAmount('')
    refocusBarcode()
  }

  const handleHold = async () => {
    if (!branchId || !profile) return
    setBusy(true)
    try {
      const payload = cart.serializeHold(branchId)
      await saveHeldSale(payload, profile.organization_id, profile.id)
      if (resumedHeldSaleIdRef.current) {
        try {
          await deleteHeldSale(resumedHeldSaleIdRef.current)
          void qc.invalidateQueries({ queryKey: queryKeys.heldSales })
        } catch {
          /* non-blocking */
        }
        resumedHeldSaleIdRef.current = null
      }
      toast('Sale held')
      cart.reset()
      clientTxnKeyRef.current = crypto.randomUUID()
      refocusBarcode()
    } catch (e) {
      toastRpcError(toast, e, 'Could not hold sale')
    } finally {
      setBusy(false)
      refocusBarcode()
    }
  }

  const handleComplete = async () => {
    if (!branchId || busy) return
    setBusy(true)
    try {
      cart.assertReady()
      const { state, totals } = cart
      let payments = state.payments
      if (payments.length === 0 && totals.grandTotal > 0) {
        // Due/credit checkout: explicit null account chip.
        if (payAccountId === null) {
          payments = [{ method: 'due', amount: totals.grandTotal }]
        } else {
          // Never invent accounts[0] / is_default — require the selected FA.
          const account = posAccounts.find((a) => a.id === payAccountId)
          if (!account) {
            toast('Select a payment account before completing', 'error')
            return
          }
          payments = [
            {
              method: methodFromAccountKind(account.account_kind),
              amount: totals.grandTotal,
              financialAccountId: account.id,
            },
          ]
        }
      }
      assertSaleReady({ ...state, payments })

      const result = (await completeSale({
        branch_id: branchId,
        customer_id: state.customerId,
        client_txn_key: clientTxnKeyRef.current,
        note: state.note || null,
        discount: state.invoiceDiscount,
        tax: state.tax,
        shipping: state.shipping,
        items: state.lines.map((l) => ({
          variant_id: l.variantId,
          qty: l.qty,
          unit_price: l.unitPrice,
          line_discount: l.lineDiscount,
        })),
        payments: payments.map((p) => ({
          method: p.method,
          amount: p.amount,
          financial_account_id: p.financialAccountId ?? null,
          reference: p.reference ?? null,
        })),
      })) as { sale_id?: string; invoice_no?: string } | null

      const saleId = result?.sale_id
      if (!saleId) throw new Error('Sale completed but no sale_id returned')

      await invalidateSaleCompletionCaches(qc, {
        customerId: state.customerId,
        branchId,
      })

      if (resumedHeldSaleIdRef.current) {
        const heldId = resumedHeldSaleIdRef.current
        resumedHeldSaleIdRef.current = null
        try {
          await deleteHeldSale(heldId)
          void qc.invalidateQueries({ queryKey: queryKeys.heldSales })
        } catch {
          /* non-blocking */
        }
      }

      if (saleDocuments.length) {
        const { failed } = await uploadTransactionDocuments(
          'sale',
          saleId,
          profile?.organization_id,
          saleDocuments,
        )
        if (failed.length) {
          toast(`Sale saved, but these documents did not upload: ${failed.join(', ')}`, 'error')
        }
        setSaleDocuments([])
      }

      const invoiceLabel = result?.invoice_no ? ` — Invoice ${result.invoice_no}` : ''
      toast(`Sale completed successfully${invoiceLabel}`)
      cart.reset()
      clientTxnKeyRef.current = crypto.randomUUID()
      setMobileCartOpen(false)
      setCompletedPreview({
        saleId,
        invoiceNo: result?.invoice_no ?? null,
      })
      setPreviewOpen(true)
    } catch (e) {
      toastRpcError(toast, e, 'Could not complete sale')
    } finally {
      setBusy(false)
      refocusBarcode()
    }
  }

  const closePreview = () => {
    setPreviewOpen(false)
    setCompletedPreview(null)
    refocusBarcode()
  }

  const startNewSaleFromPreview = () => {
    setPreviewOpen(false)
    setCompletedPreview(null)
    cart.reset()
    clientTxnKeyRef.current = crypto.randomUUID()
    refocusBarcode()
  }

  const checkoutDisabled = busy || cart.state.lines.length === 0
  const showNote = noteOpen || Boolean(cart.state.note)

  const fullyPaid = cart.state.lines.length > 0 && remainingDue <= 0
  const paymentLabel = (p: { method: string; financialAccountId?: string }) => {
    if (!p.financialAccountId && /due|credit|receivable/i.test(p.method)) {
      return 'Due / Credit'
    }
    return posAccounts.find((a) => a.id === p.financialAccountId)?.name ?? p.method
  }

  const paymentSection = (
    <>
      <div className="space-y-2 rounded-xl border border-border bg-slate-50/60 p-2">
        {cart.state.payments.map((p, i) => (
          <div
            key={`${p.financialAccountId ?? p.method}-${i}`}
            className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1 text-xs shadow-sm"
          >
            <span>
              {paymentLabel(p)} · <span className="tabular-nums">{formatBDT(p.amount)}</span>
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 px-1.5 text-xs text-danger"
              onClick={withFocus(() =>
                cart.setPayments(cart.state.payments.filter((_, j) => j !== i)),
              )}
            >
              Remove
            </Button>
          </div>
        ))}

        {!fullyPaid ? (
          <>
            {!accountsQuery.isLoading && posAccounts.length === 0 ? (
              <MissingBranchAccountsNotice className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900" />
            ) : null}
            <div
              className="scrollbar-thin flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-1"
              role="radiogroup"
              aria-label="Payment account"
            >
              {posAccounts.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  role="radio"
                  aria-checked={payAccountId === a.id}
                  className={cn(
                    'h-7 shrink-0 rounded-full border px-3 text-[11px] font-medium transition-colors',
                    payAccountId === a.id
                      ? 'border-[#E11D48] bg-[#E11D48] text-white shadow-sm shadow-rose-500/30'
                      : 'border-border bg-white text-text-primary hover:border-[#E11D48]/40 hover:bg-[#FFF1F2]',
                  )}
                  onClick={() => setPayAccountId(a.id)}
                >
                  {a.name}
                </button>
              ))}
              <button
                type="button"
                role="radio"
                aria-checked={payAccountId === null}
                className={cn(
                  'h-7 shrink-0 rounded-full border px-3 text-[11px] font-medium transition-colors',
                  payAccountId === null
                    ? 'border-[#E11D48] bg-[#E11D48] text-white shadow-sm shadow-rose-500/30'
                    : 'border-border bg-white text-text-primary hover:border-[#E11D48]/40 hover:bg-[#FFF1F2]',
                )}
                onClick={() => setPayAccountId(null)}
              >
                Due / Credit
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="relative min-w-0 flex-1">
                <Input
                  type="number"
                  min={0}
                  max={remainingDue}
                  step="0.01"
                  value={payAmount}
                  onChange={(e) => setPayAmount(clampPayAmount(e.target.value))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addPayment()
                    }
                  }}
                  placeholder="Amount"
                  className="h-9 rounded-xl bg-white pr-14 text-xs"
                  aria-label="Payment amount"
                  disabled={cart.state.lines.length === 0}
                />
                <button
                  type="button"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-primary hover:bg-primary/10 disabled:opacity-50"
                  onClick={() => setPayAmount(String(remainingDue))}
                  disabled={remainingDue <= 0}
                  aria-label="Pay exact due amount"
                >
                  Exact
                </button>
              </div>
              <Button
                type="button"
                variant="secondary"
                className="h-9 shrink-0 rounded-xl px-4 text-xs"
                onClick={addPayment}
                disabled={!(Number(payAmount) > 0)}
              >
                Add
              </Button>
            </div>
          </>
        ) : null}
      </div>

      {showNote ? (
        <Input
          value={cart.state.note}
          onChange={(e) => cart.setNote(e.target.value)}
          placeholder="Note for this sale"
          aria-label="Sale note"
          className="h-9 rounded-xl text-xs"
          autoFocus={noteOpen && !cart.state.note}
        />
      ) : null}

      {/* The cart renders twice (desktop + mobile sheet): the attach button finds this
          picker next to itself instead of through a shared ref. */}
      <div data-sale-docs>
        <DocumentPicker compact files={saleDocuments} onChange={setSaleDocuments} />
      </div>

      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          size="icon"
          className={cn(
            'h-11 w-11 shrink-0 rounded-xl',
            showNote && 'border-[#E11D48]/50 bg-[#FFF1F2] text-[#E11D48]',
          )}
          onClick={() => setNoteOpen((v) => !v || Boolean(cart.state.note))}
          aria-label={showNote ? 'Hide note' : 'Add note'}
          aria-pressed={showNote}
          title={showNote ? 'Hide note' : 'Add note'}
        >
          <StickyNote className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className={cn(
            'relative h-11 w-11 shrink-0 rounded-xl',
            saleDocuments.length > 0 && 'border-[#E11D48]/50 bg-[#FFF1F2] text-[#E11D48]',
          )}
          onClick={(e) =>
            openDocumentPicker(
              e.currentTarget.parentElement?.parentElement?.querySelector<HTMLElement>(
                '[data-sale-docs]',
              ) ?? null,
            )
          }
          aria-label="Attach documents (optional)"
          title="Attach documents (optional)"
        >
          <Paperclip className="h-4 w-4" />
          {saleDocuments.length > 0 ? (
            <span className="absolute -right-1 -top-1 rounded-full bg-[#E11D48] px-1 text-[10px] font-bold leading-4 text-white">
              {saleDocuments.length}
            </span>
          ) : null}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11 flex-1 rounded-xl text-sm"
          disabled={checkoutDisabled}
          onClick={() => void handleHold()}
        >
          <Pause className="h-3.5 w-3.5" />
          Hold
        </Button>
        <Button
          type="button"
          className="h-11 flex-[2] rounded-xl bg-[#E11D48] text-sm font-semibold shadow-md shadow-rose-500/25 hover:bg-[#be123c]"
          disabled={checkoutDisabled}
          onClick={() => void handleComplete()}
          aria-keyshortcuts="F8"
        >
          {busy
            ? 'Posting…'
            : cart.state.payments.length === 0 && cart.totals.grandTotal > 0
              ? `Pay & Complete · ${formatBDT(cart.totals.grandTotal)}`
              : 'Pay & Complete (F8)'}
        </Button>
      </div>
    </>
  )

  // Typing must stay in this field: only Enter hands focus back to the scanner.
  // Compact row inside the totals box (saves vertical space for the item list).
  const invoiceDiscountField = canDiscount ? (
    <div className="flex items-center justify-between gap-2">
      <span className="flex items-center gap-1 font-semibold text-[#E11D48]">
        <Tag className="h-3.5 w-3.5" aria-hidden />
        Discount
      </span>
      <label
        className={cn(
          'flex h-7 w-32 items-stretch overflow-hidden rounded-full border bg-white transition',
          'focus-within:border-[#E11D48] focus-within:ring-2 focus-within:ring-[#E11D48]/15',
          cart.state.invoiceDiscount > 0 ? 'border-[#E11D48]/60' : 'border-rose-200',
        )}
      >
        <span
          className="flex items-center bg-[#FFF1F2] px-2.5 text-xs font-semibold text-[#E11D48]"
          aria-hidden
        >
          −৳
        </span>
        <input
          type="number"
          inputMode="decimal"
          min={0}
          step="0.01"
          value={cart.state.invoiceDiscount || ''}
          placeholder="0"
          aria-label="Invoice discount amount"
          className="min-w-0 flex-1 bg-transparent px-2 text-right text-xs font-semibold text-[#0f172a] outline-none placeholder:font-normal placeholder:text-slate-400 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          onChange={(e) => cart.setInvoiceDiscount(Number(e.target.value) || 0)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              refocusBarcode()
            }
          }}
        />
      </label>
    </div>
  ) : null

  const cartBody = (
    <PosCartPanel
      className="min-h-fit flex-1"
      lines={cart.state.lines}
      totals={cart.totals}
      showDiscount={canDiscount}
      onAdjustQty={withFocus(cart.adjustLineQty)}
      onSetLineDiscount={canDiscount ? cart.setLineDiscount : undefined}
      onDiscountCommit={refocusBarcode}
      onRemove={withFocus(cart.removeLine)}
      discountSlot={invoiceDiscountField}
    >
      {paymentSection}
    </PosCartPanel>
  )

  if (!branchId) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-8 text-center text-sm text-text-muted">
        <p className="font-medium text-foreground">Select a branch to use POS</p>
        <p>Choose Head Office or Showroom 01–04 in the header branch switcher before selling.</p>
      </div>
    )
  }

  return (
    <div
      className={cn(
        'grid h-full min-h-0 gap-3 overflow-hidden',
        'grid-cols-1 lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_420px]',
        'pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] lg:pb-0',
      )}
    >
      <section className="flex h-full min-h-0 min-w-0 flex-col gap-2">
        <PosBarcodeInput
          ref={barcodeRef}
          onScan={handleScan}
          disabled={busy}
          loading={scanLoading}
        />

        <div className="flex flex-col gap-1.5">
          <Input
            className="h-9 w-full"
            placeholder="Search name, SKU, barcode…"
            value={catalogSearch}
            onChange={(e) => setCatalogSearch(e.target.value)}
            aria-label="Filter catalogue"
          />
          {categories.length > 0 ? (
            <div className="scrollbar-thin flex min-w-0 gap-1.5 overflow-x-auto py-1">
              <button
                type="button"
                className={cn(
                  'shrink-0 rounded-full border px-3 py-1 text-xs font-medium',
                  categoryFilter === 'all'
                    ? 'border-[#E11D48] bg-[#FFF1F2] text-[#E11D48]'
                    : 'border-border bg-white text-[#374151]',
                )}
                onClick={() => {
                  setCategoryFilter('all')
                  setCatalogSearch('')
                }}
              >
                All Products
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={cn(
                    'shrink-0 rounded-full border px-3 py-1 text-xs font-medium',
                    categoryFilter === c.id
                      ? 'border-[#E11D48] bg-[#FFF1F2] text-[#E11D48]'
                      : 'border-border bg-white text-[#374151]',
                  )}
                  onClick={() => {
                    setCategoryFilter(c.id)
                    setCatalogSearch('')
                  }}
                >
                  {c.name}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="scrollbar-thin mt-1 min-h-0 flex-1 overflow-y-auto overscroll-contain pt-1">
          <div className="grid grid-cols-2 items-stretch gap-2.5 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
            {catalogue.isLoading
              ? Array.from({ length: 10 }).map((_, i) => (
                  <Skeleton key={i} className="h-[292px] w-full rounded-xl" />
                ))
              : visibleVariants.map((v) => (
                  <PosProductCard
                    key={v.variantId}
                    variant={v}
                    onAdd={(variant) => addProductToCart(variant, { refocus: true })}
                    onPreview={openProductPreview}
                  />
                ))}
          </div>

          {catalogue.isError ? (
            <div className="space-y-3 py-12 text-center text-sm">
              <p className="font-medium text-[#E11D48]">Could not load catalogue</p>
              <p className="text-text-muted">
                {(catalogue.error as Error)?.message || 'Network or permission error'}
              </p>
              <Button type="button" variant="outline" onClick={() => void catalogue.refetch()}>
                Retry
              </Button>
            </div>
          ) : null}

          {!catalogue.isLoading && !catalogue.isError && variants.length === 0 ? (
            <div className="space-y-1 py-12 text-center text-sm text-text-muted">
              <p className="font-medium text-foreground">
                {debouncedCatalogSearch || categoryIdParam
                  ? 'No matching products'
                  : 'No available stock for this branch'}
              </p>
              <p>
                {debouncedCatalogSearch || categoryIdParam
                  ? 'Try clearing search or category filters.'
                  : 'Saleable locations have no positive available quantity for this branch.'}
              </p>
            </div>
          ) : null}

          {catalogue.hasNextPage ? (
            <div className="py-3 text-center">
              <Button
                type="button"
                variant="outline"
                disabled={catalogue.isFetchingNextPage}
                onClick={() => void catalogue.fetchNextPage()}
              >
                {catalogue.isFetchingNextPage ? 'Loading…' : 'Load more'}
              </Button>
            </div>
          ) : null}
        </div>
      </section>

      <aside className="hidden h-full min-h-0 overflow-hidden lg:flex">
        <div className="scrollbar-thin flex h-full min-h-0 w-full flex-col overflow-y-auto rounded-2xl border border-border bg-white p-3 shadow-sm">
          <div className="mb-2 flex shrink-0 items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FFF1F2] text-[#E11D48]">
              <ShoppingCart className="h-4 w-4" />
            </span>
            <span className="text-sm font-semibold text-[#0f172a]">Current Bill</span>
            {cart.state.lines.length > 0 ? (
              <span className="ml-auto rounded-full bg-[#E11D48] px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums">
                {cart.state.lines.reduce((s, l) => s + l.qty, 0)} items
              </span>
            ) : null}
          </div>

          {canReadCustomers ? (
            <PosCustomerSelect
              value={cart.state.customerId}
              onChange={(id, label) => cart.setCustomer(id, label)}
              organizationId={profile?.organization_id ?? ''}
              branchId={branchId}
              createdBy={profile?.id ?? null}
              canCreate={canCreateCustomers}
              onAfterResolve={refocusBarcode}
              className="mb-2"
            />
          ) : null}


          {cartBody}
        </div>
      </aside>

      <PosMobileCartBar
        itemCount={cart.state.lines.reduce((s, l) => s + l.qty, 0)}
        total={cart.totals.grandTotal}
        onOpen={() => setMobileCartOpen(true)}
      />

      <PosMobileCartSheet open={mobileCartOpen} onOpenChange={setMobileCartOpen}>
        <div className="scrollbar-thin flex h-full min-h-0 flex-col overflow-y-auto">
          {canReadCustomers ? (
            <PosCustomerSelect
              value={cart.state.customerId}
              onChange={(id, label) => cart.setCustomer(id, label)}
              organizationId={profile?.organization_id ?? ''}
              branchId={branchId}
              createdBy={profile?.id ?? null}
              canCreate={canCreateCustomers}
              className="mb-2"
            />
          ) : null}
          {cartBody}
        </div>
      </PosMobileCartSheet>

      <PosProductPreviewDialog
        variant={productPreview}
        open={Boolean(productPreview)}
        onOpenChange={(next) => {
          if (!next) setProductPreview(null)
        }}
        onAdd={(variant) => addProductToCart(variant, { refocus: false })}
        inCartQty={previewInCartQty}
        restoreFocusRef={previewTriggerRef}
      />

      <PosPostSalePreviewDialog
        preview={completedPreview}
        open={previewOpen}
        onClose={closePreview}
        onNewSale={startNewSaleFromPreview}
      />
    </div>
  )
}
