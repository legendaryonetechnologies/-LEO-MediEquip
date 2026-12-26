import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Boxes,
  CalendarCheck2,
  ReceiptIndianRupee,
  Printer,
  Send,
  Ban,
} from 'lucide-react'
import { useAppStore } from '@/store/useAppStore'
import { ROLES } from '@/lib/roles'
import {
  Card,
  EmptyState,
  StatusBadge,
  btnCyan,
  btnPrimary,
  btnSecondary,
  inputCls,
  labelCls,
} from '@/components/ui/primitives'
import { Modal } from '@/components/ui/Modal'
import { PrintDocumentFrame } from '@/components/PrintDocumentFrame'
import { formatDate, formatDateTime, formatINR } from '@/lib/utils'

export function QuotationDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const {
    db,
    submitQuotationForApproval,
    reviewQuotation,
    allocateSerialsToQuote,
    scheduleInstallation,
    createInvoice,
    cancelQuotation,
    pushToast,
  } = useAppStore()
  const perms = ROLES[db.activeRole].permissions.quotations

  const quote = db.quotations.find((q) => q.id === id)
  const [reviewOpen, setReviewOpen] = useState<'approved' | 'rejected' | null>(null)
  const [reviewNote, setReviewNote] = useState('')
  const [allocOpen, setAllocOpen] = useState(false)
  const [selectedSerials, setSelectedSerials] = useState<string[]>([])
  const [instOpen, setInstOpen] = useState(false)
  const [instDate, setInstDate] = useState('2026-12-30')
  const [instTime, setInstTime] = useState('10:30')
  const [installerName, setInstallerName] = useState(db.settings.dictionaries.installers[0] ?? '')
  const [instNote, setInstNote] = useState('')

  if (!quote) {
    return (
      <EmptyState
        icon={<ArrowLeft className="h-6 w-6" />}
        title="Quotation not found"
        description="The quotation record may have been removed or the URL is invalid."
        action={
          <button type="button" onClick={() => navigate('/quotations')} className={btnPrimary}>
            Back to Quotations
          </button>
        }
      />
    )
  }

  const allocatedIds = quote.lineItems.flatMap((l) => l.allocatedSerialIds)
  const availableInStock = db.equipment.filter(
    (e) => e.stockStatus === 'in_stock' && quote.lineItems.some((l) => l.modelId === e.modelId),
  )

  const handleToggleSerial = (sid: string) => {
    setSelectedSerials((prev) =>
      prev.includes(sid) ? prev.filter((x) => x !== sid) : [...prev, sid],
    )
  }

  const handleAllocate = () => {
    const res = allocateSerialsToQuote(quote.id, selectedSerials)
    if (!res.ok) {
      pushToast({ title: 'Allocation failed', description: res.error, type: 'error' })
      return
    }
    pushToast({
      title: 'Serial stock reserved',
      description: `Allocated ${selectedSerials.length} unit(s) to ${quote.refId}.`,
      type: 'success',
    })
    setAllocOpen(false)
    setSelectedSerials([])
  }

  const handleScheduleInst = () => {
    const res = scheduleInstallation({
      quoteId: quote.id,
      serialIds: allocatedIds,
      appointmentDate: instDate,
      appointmentTime: instTime,
      installerName,
      installationNote: instNote,
    })
    if (!res.ok) {
      pushToast({ title: 'Could not schedule', description: res.error, type: 'error' })
      return
    }
    pushToast({
      title: 'Installation scheduled',
      description: `${res.data?.refId} booked for ${instDate}.`,
      type: 'success',
    })
    setInstOpen(false)
    if (res.data) navigate(`/installations/${res.data.id}`)
  }

  const handleCreateInvoice = () => {
    const res = createInvoice({
      customerId: quote.customerId,
      quoteId: quote.id,
      installationId: quote.linkedInstallationId,
      equipmentAmount: quote.subtotal,
      serviceFee: quote.serviceAddOnTotal,
      warrantyAdjustment: 0,
      warrantyAdjustmentReason: '',
      taxRatePercent: quote.taxRatePercent,
      issueDate: '2026-12-26',
      dueDate: '2027-01-25',
      notes: `Generated from quotation ${quote.refId}.`,
      postImmediately: false,
    })
    if (!res.ok) {
      pushToast({ title: 'Cannot create invoice', description: res.error, type: 'error' })
      return
    }
    pushToast({
      title: 'Draft invoice created',
      description: res.data?.invoiceNumber,
      type: 'success',
    })
    if (res.data) navigate(`/billing/${res.data.id}`)
  }

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/quotations')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-navy-900 dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Quotations
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => window.print()} className={btnSecondary}>
            <Printer className="h-3.5 w-3.5" /> Print DEMO Quote
          </button>

          {quote.status === 'draft' && (
            <button
              type="button"
              onClick={() => {
                const res = submitQuotationForApproval(quote.id)
                if (res.ok) pushToast({ title: 'Submitted for approval', type: 'success' })
              }}
              className={btnCyan}
            >
              <Send className="h-3.5 w-3.5" /> Submit for Approval
            </button>
          )}

          {(quote.status === 'pending_approval' || quote.status === 'draft') && perms.approve && (
            <>
              <button type="button" onClick={() => setReviewOpen('approved')} className={btnPrimary}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Approve
              </button>
              <button
                type="button"
                onClick={() => setReviewOpen('rejected')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              >
                <XCircle className="h-3.5 w-3.5" /> Reject
              </button>
            </>
          )}

          {quote.status === 'approved' && perms.allocate && (
            <button type="button" onClick={() => setAllocOpen(true)} className={btnCyan}>
              <Boxes className="h-3.5 w-3.5" /> Allocate Serial Stock
            </button>
          )}

          {quote.status === 'allocated' && !quote.linkedInstallationId && (
            <button type="button" onClick={() => setInstOpen(true)} className={btnCyan}>
              <CalendarCheck2 className="h-3.5 w-3.5" /> Schedule Handover
            </button>
          )}

          {quote.status === 'allocated' && !quote.linkedInvoiceId && ROLES[db.activeRole].permissions.billing.create && (
            <button type="button" onClick={handleCreateInvoice} className={btnPrimary}>
              <ReceiptIndianRupee className="h-3.5 w-3.5" /> Create Invoice
            </button>
          )}

          {quote.status !== 'cancelled' && quote.status !== 'rejected' && (
            <button
              type="button"
              onClick={() => {
                const res = cancelQuotation(quote.id, 'Cancelled from quotation detail screen')
                if (res.ok) pushToast({ title: 'Quotation cancelled', description: 'Any reserved stock has been released back to In Stock.', type: 'warning' })
              }}
              className={btnSecondary}
            >
              <Ban className="h-3.5 w-3.5" /> Cancel
            </button>
          )}
        </div>
      </div>

      {/* Printable Quotation Surface */}
      <PrintDocumentFrame docType="QUOTATION (DEMO)" refNumber={quote.refId}>
        <div className="mb-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Prepared For</div>
            <div className="mt-1 text-sm font-bold text-navy-900 dark:text-white">{quote.institutionAlias}</div>
            <div className="text-slate-600 dark:text-slate-400">{quote.siteName}</div>
          </div>
          <div className="sm:text-right space-y-1">
            <div className="flex sm:justify-end items-center gap-2">
              <span className="text-slate-500">Status:</span>
              <StatusBadge status={quote.status} />
            </div>
            <div>
              <span className="text-slate-500">Valid Until: </span>
              <span className="font-semibold">{formatDate(quote.validityDate, db.settings.dateFormat)}</span>
            </div>
            <div>
              <span className="text-slate-500">Created: </span>
              <span>{formatDateTime(quote.createdAt)}</span>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] font-bold uppercase text-slate-500">
              <tr>
                <th className="px-3.5 py-2.5">Model / Device</th>
                <th className="px-3.5 py-2.5 text-center">Qty</th>
                <th className="px-3.5 py-2.5 text-right">Unit Price</th>
                <th className="px-3.5 py-2.5">Service Add-on</th>
                <th className="px-3.5 py-2.5 text-right">Add-on Fee</th>
                <th className="px-3.5 py-2.5 text-right">Line Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {quote.lineItems.map((li) => (
                <tr key={li.id}>
                  <td className="px-3.5 py-3">
                    <div className="font-bold text-navy-900 dark:text-white">{li.modelCode}</div>
                    <div className="text-[11px] text-slate-500">{li.deviceTypeLabel}</div>
                    {li.allocatedSerialIds.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {li.allocatedSerialIds.map((sid) => {
                          const eq = db.equipment.find((e) => e.id === sid)
                          return (
                            <span
                              key={sid}
                              className="rounded bg-cyan-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-800 border border-cyan-200"
                            >
                              {eq?.serialNumber ?? sid}
                            </span>
                          )
                        })}
                      </div>
                    )}
                  </td>
                  <td className="px-3.5 py-3 text-center font-semibold">{li.qty}</td>
                  <td className="px-3.5 py-3 text-right tabular-nums">{formatINR(li.unitPriceSnapshot)}</td>
                  <td className="px-3.5 py-3 text-slate-600 dark:text-slate-300">{li.serviceAddOn}</td>
                  <td className="px-3.5 py-3 text-right tabular-nums">{formatINR(li.serviceAddOnAmount)}</td>
                  <td className="px-3.5 py-3 text-right font-bold tabular-nums">
                    {formatINR(li.qty * li.unitPriceSnapshot + li.serviceAddOnAmount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="text-xs text-slate-600 dark:text-slate-300 max-w-md space-y-1">
            <div><strong className="text-navy-900 dark:text-white">Requirement Note:</strong> {quote.requirementNote}</div>
            {quote.approvalNote && (
              <div><strong className="text-navy-900 dark:text-white">Review Note:</strong> {quote.approvalNote}</div>
            )}
          </div>
          <div className="w-full sm:w-64 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Subtotal</span>
              <span className="font-semibold tabular-nums">{formatINR(quote.subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Service Add-ons</span>
              <span className="font-semibold tabular-nums">{formatINR(quote.serviceAddOnTotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Demo Tax ({quote.taxRatePercent}%)</span>
              <span className="font-semibold tabular-nums">{formatINR(quote.taxAmount)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-300 pt-2 text-sm font-bold text-navy-900 dark:border-slate-700 dark:text-white">
              <span>Grand Total</span>
              <span className="tabular-nums">{formatINR(quote.quoteTotal)}</span>
            </div>
          </div>
        </div>
      </PrintDocumentFrame>

      {/* Downstream Links & History */}
      <div className="no-print grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4 space-y-2 text-xs">
          <h3 className="text-sm font-bold text-navy-900 dark:text-white">Downstream Records</h3>
          <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
            <span className="text-slate-500">Installation / Handover</span>
            {quote.linkedInstallationId ? (
              <button
                type="button"
                onClick={() => navigate(`/installations/${quote.linkedInstallationId}`)}
                className="font-semibold text-cyan-700 hover:underline"
              >
                Open Handover Record
              </button>
            ) : (
              <span className="text-slate-400">Not scheduled yet</span>
            )}
          </div>
          <div className="flex items-center justify-between py-1.5">
            <span className="text-slate-500">Customer Invoice</span>
            {quote.linkedInvoiceId ? (
              <button
                type="button"
                onClick={() => navigate(`/billing/${quote.linkedInvoiceId}`)}
                className="font-semibold text-cyan-700 hover:underline"
              >
                Open Invoice
              </button>
            ) : (
              <span className="text-slate-400">Not created yet</span>
            )}
          </div>
        </Card>

        <Card className="p-4 space-y-2 text-xs">
          <h3 className="text-sm font-bold text-navy-900 dark:text-white">Revision Trail</h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {quote.revisions.map((r) => (
              <div key={r.version} className="flex justify-between py-1.5 gap-2">
                <span><strong className="font-mono">v{r.version}</strong> {r.summary}</span>
                <span className="text-slate-400 shrink-0">{formatDateTime(r.timestamp)}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Approve / Reject Modal */}
      <Modal
        open={Boolean(reviewOpen)}
        onClose={() => setReviewOpen(null)}
        title={reviewOpen === 'approved' ? 'Approve Quotation' : 'Reject Quotation'}
        size="sm"
        footer={
          <>
            <button type="button" onClick={() => setReviewOpen(null)} className={btnSecondary}>
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (!reviewOpen) return
                const res = reviewQuotation(quote.id, reviewOpen, reviewNote)
                if (!res.ok) pushToast({ title: 'Review failed', description: res.error, type: 'error' })
                else pushToast({ title: reviewOpen === 'approved' ? 'Quotation approved' : 'Quotation rejected', type: 'success' })
                setReviewOpen(null)
                setReviewNote('')
              }}
              className={reviewOpen === 'approved' ? btnPrimary : 'rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white'}
            >
              Confirm {reviewOpen === 'approved' ? 'Approval' : 'Rejection'}
            </button>
          </>
        }
      >
        <label className={labelCls}>Review Note</label>
        <textarea
          rows={3}
          value={reviewNote}
          onChange={(e) => setReviewNote(e.target.value)}
          placeholder="Add an approval comment or rejection reason…"
          className={inputCls}
        />
      </Modal>

      {/* Allocate Serial Stock Modal */}
      <Modal
        open={allocOpen}
        onClose={() => setAllocOpen(false)}
        title="Allocate In-Stock Serial Units"
        subtitle="Selected units will be atomically reserved and removed from available stock."
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setAllocOpen(false)} className={btnSecondary}>
              Cancel
            </button>
            <button type="button" onClick={handleAllocate} disabled={selectedSerials.length === 0} className={btnCyan}>
              Reserve {selectedSerials.length} Unit(s)
            </button>
          </>
        }
      >
        {availableInStock.length === 0 ? (
          <div className="py-6 text-center text-xs text-amber-700 bg-amber-50 rounded-xl border border-amber-200 px-4">
            No matching In Stock serial units are available for the models on this quote. Register stock in Equipment Catalogue first.
          </div>
        ) : (
          <div className="space-y-2">
            {availableInStock.map((eq) => {
              const checked = selectedSerials.includes(eq.id)
              return (
                <label
                  key={eq.id}
                  className={`flex items-center justify-between gap-3 rounded-xl border p-3 cursor-pointer transition ${
                    checked ? 'border-cyan-500 bg-cyan-50/50 dark:bg-cyan-950/30' : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleToggleSerial(eq.id)}
                      className="rounded border-slate-300 text-cyan-600"
                    />
                    <div>
                      <div className="font-mono text-xs font-bold text-navy-900 dark:text-white">
                        {eq.serialNumber}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {eq.refId} · {eq.modelCode} · {eq.deviceTypeLabel}
                      </div>
                    </div>
                  </div>
                  <StatusBadge status={eq.stockStatus} />
                </label>
              )
            })}
          </div>
        )}
      </Modal>

      {/* Schedule Installation Modal */}
      <Modal
        open={instOpen}
        onClose={() => setInstOpen(false)}
        title="Schedule Installation & Handover"
        subtitle="Creates a documented calendar appointment linked to the allocated serial units."
        size="sm"
        footer={
          <>
            <button type="button" onClick={() => setInstOpen(false)} className={btnSecondary}>
              Cancel
            </button>
            <button type="button" onClick={handleScheduleInst} className={btnPrimary}>
              Book Appointment
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Appointment Date</label>
              <input type="date" value={instDate} onChange={(e) => setInstDate(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Time Slot</label>
              <input type="time" value={instTime} onChange={(e) => setInstTime(e.target.value)} className={inputCls} />
            </div>
          </div>
          <div>
            <label className={labelCls}>Assigned Installer</label>
            <select value={installerName} onChange={(e) => setInstallerName(e.target.value)} className={inputCls}>
              {db.settings.dictionaries.installers.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Note</label>
            <textarea rows={2} value={instNote} onChange={(e) => setInstNote(e.target.value)} className={inputCls} placeholder="Entry gate, contact person alias…" />
          </div>
        </div>
      </Modal>
    </div>
  )
}
