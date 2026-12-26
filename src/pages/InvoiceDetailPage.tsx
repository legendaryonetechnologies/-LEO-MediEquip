import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, Printer, IndianRupee, CheckCircle2, RotateCcw } from 'lucide-react'
import { useAppStore } from '@/store/useAppStore'
import { ROLES } from '@/lib/roles'
import { Card, EmptyState, StatusBadge, btnCyan, btnPrimary, btnSecondary, inputCls, labelCls } from '@/components/ui/primitives'
import { Modal } from '@/components/ui/Modal'
import { PrintDocumentFrame } from '@/components/PrintDocumentFrame'
import { formatDate, formatINR } from '@/lib/utils'
import type { PaymentEntry } from '@/types/domain'

export function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { db, postInvoice, recordPayment, reverseOrVoidInvoice, pushToast } = useAppStore()
  const perms = ROLES[db.activeRole].permissions.billing

  const inv = db.invoices.find((i) => i.id === id)
  const [payOpen, setPayOpen] = useState(false)
  const [payAmount, setPayAmount] = useState(inv?.balanceAmount ?? 0)
  const [payMethod, setPayMethod] = useState<PaymentEntry['method']>('NEFT (Demo)')
  const [payRef, setPayRef] = useState('DEMO-TXN-2026-01')

  const [revOpen, setRevOpen] = useState<'voided' | 'reversed' | null>(null)
  const [revReason, setRevReason] = useState('')

  if (!inv) {
    return (
      <EmptyState
        icon={<ArrowLeft className="h-6 w-6" />}
        title="Invoice not found"
        description="Return to Billing & Supplier Accounts."
        action={
          <button type="button" onClick={() => navigate('/billing')} className={btnPrimary}>
            Back to Billing
          </button>
        }
      />
    )
  }

  const handlePay = () => {
    const res = recordPayment(inv.id, {
      date: '2026-12-26',
      amount: payAmount,
      method: payMethod,
      referenceNote: payRef,
    })
    if (!res.ok) {
      pushToast({ title: 'Payment blocked', description: res.error, type: 'error' })
      return
    }
    pushToast({ title: 'Demo payment recorded', description: formatINR(payAmount), type: 'success' })
    setPayOpen(false)
  }

  const handleReverse = () => {
    if (!revOpen) return
    const res = reverseOrVoidInvoice(inv.id, revOpen, revReason)
    if (!res.ok) {
      pushToast({ title: 'Action failed', description: res.error, type: 'error' })
      return
    }
    pushToast({ title: `Invoice marked ${revOpen}`, description: 'Audit history preserved.', type: 'warning' })
    setRevOpen(null)
    setRevReason('')
  }

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/billing')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-navy-900 dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Billing
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => window.print()} className={btnSecondary}>
            <Printer className="h-3.5 w-3.5" /> Print DEMO Invoice
          </button>
          {inv.status === 'draft' && perms.post && (
            <button
              type="button"
              onClick={() => {
                const res = postInvoice(inv.id)
                if (res.ok) pushToast({ title: 'Invoice posted to ledger', type: 'success' })
              }}
              className={btnCyan}
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> Post Invoice
            </button>
          )}
          {inv.balanceAmount > 0 && inv.status !== 'draft' && inv.status !== 'voided' && inv.status !== 'reversed' && perms.payment && (
            <button
              type="button"
              onClick={() => {
                setPayAmount(inv.balanceAmount)
                setPayOpen(true)
              }}
              className={btnPrimary}
            >
              <IndianRupee className="h-3.5 w-3.5" /> Record Demo Payment
            </button>
          )}
          {inv.status !== 'voided' && inv.status !== 'reversed' && perms.reverse && (
            <button
              type="button"
              onClick={() => setRevOpen(inv.status === 'draft' ? 'voided' : 'reversed')}
              className={btnSecondary}
            >
              <RotateCcw className="h-3.5 w-3.5" /> {inv.status === 'draft' ? 'Void Draft' : 'Reverse Invoice'}
            </button>
          )}
        </div>
      </div>

      <PrintDocumentFrame docType="INVOICE STATEMENT (DEMO)" refNumber={inv.invoiceNumber}>
        <div className="mb-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400">Billed To</div>
            <div className="mt-1 text-sm font-bold text-navy-900 dark:text-white">{inv.institutionAlias}</div>
            <div>{inv.siteName}</div>
            {inv.quoteRef && <div className="mt-1 font-mono text-slate-500">Order / Quote Ref: {inv.quoteRef}</div>}
          </div>
          <div className="sm:text-right space-y-1">
            <div><StatusBadge status={inv.status} /></div>
            <div>Issue Date: <strong>{formatDate(inv.issueDate, db.settings.dateFormat)}</strong></div>
            <div>Due Date: <strong>{formatDate(inv.dueDate, db.settings.dateFormat)}</strong></div>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 mb-4">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Description</th>
                <th className="px-4 py-2.5 text-right">Amount (INR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              <tr>
                <td className="px-4 py-2.5">Equipment Supply Amount</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{formatINR(inv.equipmentAmount)}</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5">Service / Installation / AMC Fee</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{formatINR(inv.serviceFee)}</td>
              </tr>
              {inv.warrantyAdjustment !== 0 && (
                <tr>
                  <td className="px-4 py-2.5">
                    Warranty Charge / Reversal
                    {inv.warrantyAdjustmentReason && <div className="text-[11px] text-slate-500">{inv.warrantyAdjustmentReason}</div>}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{formatINR(inv.warrantyAdjustment)}</td>
                </tr>
              )}
              <tr>
                <td className="px-4 py-2.5">Demo Tax ({inv.taxRatePercent}%)</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{formatINR(inv.taxAmount)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="flex justify-end">
          <div className="w-full sm:w-72 space-y-1.5 text-xs">
            <div className="flex justify-between font-bold text-navy-900 dark:text-white text-sm">
              <span>Invoice Total</span>
              <span className="tabular-nums">{formatINR(inv.totalAmount)}</span>
            </div>
            <div className="flex justify-between text-emerald-600 font-semibold">
              <span>Paid (Demo Entries)</span>
              <span className="tabular-nums">{formatINR(inv.paidAmount)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-300 pt-1.5 font-bold text-rose-600 dark:border-slate-700">
              <span>Balance Due</span>
              <span className="tabular-nums">{formatINR(inv.balanceAmount)}</span>
            </div>
          </div>
        </div>

        {inv.reversalReason && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
            <strong>{inv.status === 'voided' ? 'Voided' : 'Reversed'}:</strong> {inv.reversalReason}
          </div>
        )}
      </PrintDocumentFrame>

      <Card className="no-print p-4">
        <h3 className="text-sm font-bold text-navy-900 dark:text-white mb-2">
          Recorded Local Demo Payments ({inv.payments.length})
        </h3>
        {inv.payments.length === 0 ? (
          <div className="text-xs text-slate-400">No payments logged against this invoice yet.</div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {inv.payments.map((p) => (
              <div key={p.id} className="flex items-center justify-between py-2">
                <div>
                  <span className="font-semibold">{p.method}</span> · <span className="font-mono text-slate-500">{p.referenceNote}</span>
                  <div className="text-[11px] text-slate-400">{formatDate(p.date, db.settings.dateFormat)}</div>
                </div>
                <span className="font-bold text-emerald-600 tabular-nums">{formatINR(p.amount)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title="Record Local Demo Payment"
        subtitle="Simulated ledger entry only — no real bank or payment gateway connection."
        size="sm"
        footer={
          <>
            <button type="button" onClick={() => setPayOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="button" onClick={handlePay} className={btnPrimary}>Record Entry</button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className={labelCls}>Amount (INR, max {formatINR(inv.balanceAmount)})</label>
            <input type="number" min={1} max={inv.balanceAmount} value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Method (Simulated)</label>
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentEntry['method'])} className={inputCls}>
              <option value="NEFT (Demo)">NEFT (Demo)</option>
              <option value="UPI (Demo)">UPI (Demo)</option>
              <option value="Bank Transfer (Demo)">Bank Transfer (Demo)</option>
              <option value="Cheque (Demo)">Cheque (Demo)</option>
              <option value="Card (Demo)">Card (Demo)</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>Reference Note</label>
            <input type="text" value={payRef} onChange={(e) => setPayRef(e.target.value)} className={`${inputCls} font-mono`} />
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(revOpen)}
        onClose={() => setRevOpen(null)}
        title={revOpen === 'voided' ? 'Void Draft Invoice' : 'Reverse Posted Invoice'}
        subtitle="Preserves the original record and logs the reversal reason in audit history."
        size="sm"
        footer={
          <>
            <button type="button" onClick={() => setRevOpen(null)} className={btnSecondary}>Cancel</button>
            <button type="button" onClick={handleReverse} className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white">
              Confirm
            </button>
          </>
        }
      >
        <label className={labelCls}>Reason *</label>
        <textarea rows={3} value={revReason} onChange={(e) => setRevReason(e.target.value)} placeholder="Explain why this entry is reversed or voided…" className={inputCls} />
      </Modal>
    </div>
  )
}
