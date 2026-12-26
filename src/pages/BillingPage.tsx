import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, ReceiptIndianRupee, Truck, Download, CheckCircle2 } from 'lucide-react'
import { useAppStore } from '@/store/useAppStore'
import { ROLES } from '@/lib/roles'
import {
  Card,
  PageHeader,
  StatusBadge,
  btnCyan,
  btnPrimary,
  btnSecondary,
  inputCls,
  labelCls,
} from '@/components/ui/primitives'
import { Modal } from '@/components/ui/Modal'
import { isInvoiceOutstanding } from '@/lib/businessRules'
import { exportToCsv, formatDate, formatINR } from '@/lib/utils'

export function BillingPage() {
  const navigate = useNavigate()
  const { db, createInvoice, addSupplierPO, receiveSupplierPO, pushToast } = useAppStore()
  const perms = ROLES[db.activeRole].permissions.billing

  const [tab, setTab] = useState<'invoices' | 'pos'>('invoices')
  const [statusFilter, setStatusFilter] = useState('all')

  // Invoice modal
  const [invOpen, setInvOpen] = useState(false)
  const [customerId, setCustomerId] = useState(db.customers[0]?.id ?? '')
  const [equipmentAmount, setEquipmentAmount] = useState(78000)
  const [serviceFee, setServiceFee] = useState(4500)
  const [warrantyAdj, setWarrantyAdj] = useState(0)
  const [warrantyReason, setWarrantyReason] = useState('')
  const [taxRate, setTaxRate] = useState(db.settings.defaultTaxRatePercent)
  const [dueDate, setDueDate] = useState('2027-01-25')
  const [invNotes, setInvNotes] = useState('')

  // Supplier PO modal
  const [poOpen, setPoOpen] = useState(false)
  const [poSupplier, setPoSupplier] = useState(db.settings.dictionaries.suppliers[0] ?? '')
  const [poBranch, setPoBranch] = useState(db.branches[0]?.id ?? '')
  const [poModelId, setPoModelId] = useState(db.models[0]?.id ?? '')
  const [poQty, setPoQty] = useState(2)
  const [poUnitCost, setPoUnitCost] = useState(55000)
  const [poExpected, setPoExpected] = useState('2027-01-15')

  // Receive PO modal
  const [rcvPoId, setRcvPoId] = useState<string | null>(null)
  const [rcvRef, setRcvRef] = useState('GRN-26-099')
  const [rcvAddStock, setRcvAddStock] = useState(true)

  const invoices = useMemo(
    () =>
      db.invoices
        .filter((i) => !i.archived && (statusFilter === 'all' || i.status === statusFilter))
        .sort((a, b) => b.issueDate.localeCompare(a.issueDate)),
    [db.invoices, statusFilter],
  )

  const totals = useMemo(() => {
    const active = db.invoices.filter(
      (i) => !i.archived && i.status !== 'draft' && i.status !== 'voided' && i.status !== 'reversed',
    )
    return {
      billed: active.reduce((s, i) => s + i.totalAmount, 0),
      collected: active.reduce((s, i) => s + i.paidAmount, 0),
      outstanding: active.filter(isInvoiceOutstanding).reduce((s, i) => s + i.balanceAmount, 0),
      overdueCount: active.filter((i) => i.status === 'overdue').length,
    }
  }, [db.invoices])

  const handleCreateInvoice = (postNow: boolean) => {
    const res = createInvoice({
      customerId,
      equipmentAmount,
      serviceFee,
      warrantyAdjustment: warrantyAdj,
      warrantyAdjustmentReason: warrantyReason,
      taxRatePercent: taxRate,
      issueDate: '2026-12-26',
      dueDate,
      notes: invNotes,
      postImmediately: postNow,
    })
    if (!res.ok) {
      pushToast({ title: 'Could not create invoice', description: res.error, type: 'error' })
      return
    }
    pushToast({ title: postNow ? 'Invoice posted' : 'Draft invoice saved', description: res.data?.invoiceNumber, type: 'success' })
    setInvOpen(false)
    if (res.data) navigate(`/billing/${res.data.id}`)
  }

  const handleCreatePO = () => {
    const res = addSupplierPO({
      supplierName: poSupplier,
      branchId: poBranch,
      orderDate: '2026-12-26',
      expectedDate: poExpected,
      modelId: poModelId,
      qty: poQty,
      unitCost: poUnitCost,
    })
    if (!res.ok) {
      pushToast({ title: 'PO creation failed', description: res.error, type: 'error' })
      return
    }
    pushToast({ title: 'Supplier PO created', description: res.data?.poNumber, type: 'success' })
    setPoOpen(false)
  }

  const handleReceivePO = () => {
    if (!rcvPoId) return
    const res = receiveSupplierPO(rcvPoId, rcvRef, rcvAddStock)
    if (!res.ok) {
      pushToast({ title: 'Receipt failed', description: res.error, type: 'error' })
      return
    }
    pushToast({
      title: 'Supplier PO received',
      description: rcvAddStock ? `Added ${res.data?.serialsCreated ?? 0} serial unit(s) to In Stock.` : 'Receipt logged.',
      type: 'success',
    })
    setRcvPoId(null)
  }

  const handleExport = () => {
    exportToCsv(
      'leo-mediequip-billing-ledger.csv',
      ['Invoice #', 'Ref ID', 'Institution', 'Equipment', 'Service Fee', 'Warranty Adj', 'Tax', 'Total', 'Paid (Demo)', 'Balance', 'Due Date', 'Status'],
      invoices.map((i) => [
        i.invoiceNumber,
        i.refId,
        i.institutionAlias,
        i.equipmentAmount,
        i.serviceFee,
        i.warrantyAdjustment,
        i.taxAmount,
        i.totalAmount,
        i.paidAmount,
        i.balanceAmount,
        i.dueDate,
        i.status,
      ]),
    )
    pushToast({ title: 'Ledger exported', type: 'info' })
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Billing & Supplier Accounts"
        description="Ledger postings, local demo payment entries, warranty adjustments/reversals & supplier PO receipts."
        actions={
          <>
            <button type="button" onClick={handleExport} className={btnSecondary}>
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
            {perms.create && (
              <>
                <button type="button" onClick={() => setPoOpen(true)} className={btnSecondary}>
                  <Truck className="h-3.5 w-3.5" /> New Supplier PO
                </button>
                <button type="button" onClick={() => setInvOpen(true)} className={btnPrimary}>
                  <Plus className="h-3.5 w-3.5" /> New Invoice
                </button>
              </>
            )}
          </>
        }
      />

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Posted Billed (INR)</div>
          <div className="mt-0.5 font-display text-xl font-bold text-navy-900 tabular-nums dark:text-white">{formatINR(totals.billed)}</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Collected (Demo Entries)</div>
          <div className="mt-0.5 font-display text-xl font-bold text-emerald-600 tabular-nums">{formatINR(totals.collected)}</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Outstanding Balance</div>
          <div className="mt-0.5 font-display text-xl font-bold text-amber-600 tabular-nums">{formatINR(totals.outstanding)}</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Overdue Invoices</div>
          <div className="mt-0.5 font-display text-xl font-bold text-rose-600 tabular-nums">{totals.overdueCount}</div>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setTab('invoices')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === 'invoices' ? 'bg-navy-900 text-white dark:bg-cyan-600' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <ReceiptIndianRupee className="h-3.5 w-3.5" /> Invoices &amp; Ledger ({invoices.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('pos')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === 'pos' ? 'bg-navy-900 text-white dark:bg-cyan-600' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Truck className="h-3.5 w-3.5" /> Supplier POs ({db.supplierPOs.length})
          </button>
        </div>

        {tab === 'invoices' && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="all">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="posted">Posted</option>
            <option value="partially_paid">Partially Paid</option>
            <option value="paid">Paid</option>
            <option value="overdue">Overdue</option>
            <option value="voided">Voided</option>
            <option value="reversed">Reversed</option>
          </select>
        )}
      </div>

      {tab === 'invoices' ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                <tr>
                  <th className="px-4 py-3">Invoice / Order</th>
                  <th className="px-4 py-3">Institution</th>
                  <th className="px-4 py-3 text-right">Service Fee</th>
                  <th className="px-4 py-3 text-right">Warranty Adj</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {invoices.map((i) => (
                  <tr key={i.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <div className="font-mono font-bold text-cyan-700 dark:text-cyan-400">{i.invoiceNumber}</div>
                      <div className="text-[11px] text-slate-400">{i.quoteRef ?? 'Direct Entry'} · {i.refId}</div>
                    </td>
                    <td className="px-4 py-3 font-semibold text-navy-900 dark:text-white">{i.institutionAlias}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatINR(i.serviceFee)}</td>
                    <td className={`px-4 py-3 text-right tabular-nums ${i.warrantyAdjustment < 0 ? 'text-emerald-600' : i.warrantyAdjustment > 0 ? 'text-rose-600' : 'text-slate-400'}`}>
                      {i.warrantyAdjustment === 0 ? '—' : formatINR(i.warrantyAdjustment)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-navy-900 dark:text-white">{formatINR(i.totalAmount)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-emerald-600">{formatINR(i.paidAmount)}</td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-slate-800 dark:text-slate-200">{formatINR(i.balanceAmount)}</td>
                    <td className="px-4 py-3"><StatusBadge status={i.status} /></td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => navigate(`/billing/${i.id}`)}
                        className="font-semibold text-cyan-700 hover:underline dark:text-cyan-400"
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                <tr>
                  <th className="px-4 py-3">PO Number</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3">Model / Qty</th>
                  <th className="px-4 py-3">Expected</th>
                  <th className="px-4 py-3 text-right">Total Cost</th>
                  <th className="px-4 py-3">Receipt Ref</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {db.supplierPOs.map((po) => (
                  <tr key={po.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono font-bold text-cyan-700 dark:text-cyan-400">{po.poNumber}</td>
                    <td className="px-4 py-3 font-semibold">{po.supplierName}</td>
                    <td className="px-4 py-3">{po.modelCode} ×{po.qty}</td>
                    <td className="px-4 py-3">{formatDate(po.expectedDate, db.settings.dateFormat)}</td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums">{formatINR(po.totalCost)}</td>
                    <td className="px-4 py-3 font-mono text-slate-500">{po.receiptRef ?? '—'}</td>
                    <td className="px-4 py-3"><StatusBadge status={po.status} /></td>
                    <td className="px-4 py-3 text-right">
                      {po.status === 'ordered' && perms.create ? (
                        <button
                          type="button"
                          onClick={() => {
                            setRcvPoId(po.id)
                            setRcvRef(`GRN-26-${Math.floor(100 + Math.random() * 899)}`)
                          }}
                          className="inline-flex items-center gap-1 rounded-md bg-cyan-50 px-2 py-1 text-[11px] font-semibold text-cyan-800 hover:bg-cyan-100"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Receive
                        </button>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Create Invoice Modal */}
      <Modal
        open={invOpen}
        onClose={() => setInvOpen(false)}
        title="Create Customer Invoice (DEMO)"
        subtitle="Administrative billing entry only — not a real tax invoice."
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setInvOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="button" onClick={() => handleCreateInvoice(false)} className={btnSecondary}>Save Draft</button>
            <button type="button" onClick={() => handleCreateInvoice(true)} className={btnCyan}>Post to Ledger</button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className={labelCls}>Customer Institution</label>
            <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className={inputCls}>
              {db.customers.map((c) => <option key={c.id} value={c.id}>{c.alias}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div><label className={labelCls}>Equipment (INR)</label><input type="number" min={0} value={equipmentAmount} onChange={(e) => setEquipmentAmount(Number(e.target.value))} className={inputCls} /></div>
            <div><label className={labelCls}>Service Fee (INR)</label><input type="number" min={0} value={serviceFee} onChange={(e) => setServiceFee(Number(e.target.value))} className={inputCls} /></div>
            <div><label className={labelCls}>Warranty Adj (+/-)</label><input type="number" value={warrantyAdj} onChange={(e) => setWarrantyAdj(Number(e.target.value))} className={inputCls} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className={labelCls}>Demo Tax (%)</label><input type="number" min={0} max={28} value={taxRate} onChange={(e) => setTaxRate(Number(e.target.value))} className={inputCls} /></div>
            <div><label className={labelCls}>Due Date</label><input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={inputCls} /></div>
          </div>
          <div><label className={labelCls}>Warranty Adjustment Reason</label><input type="text" value={warrantyReason} onChange={(e) => setWarrantyReason(e.target.value)} placeholder="Optional credit or charge explanation" className={inputCls} /></div>
          <div><label className={labelCls}>Notes</label><textarea rows={2} value={invNotes} onChange={(e) => setInvNotes(e.target.value)} className={inputCls} /></div>
        </div>
      </Modal>

      {/* Supplier PO Modal */}
      <Modal
        open={poOpen}
        onClose={() => setPoOpen(false)}
        title="Create Supplier Purchase Order (DEMO)"
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setPoOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="button" onClick={handleCreatePO} className={btnPrimary}>Place PO</button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className={labelCls}>Supplier</label><select value={poSupplier} onChange={(e) => setPoSupplier(e.target.value)} className={inputCls}>{db.settings.dictionaries.suppliers.map((s) => <option key={s} value={s}>{s}</option>)}</select></div>
            <div><label className={labelCls}>Branch</label><select value={poBranch} onChange={(e) => setPoBranch(e.target.value)} className={inputCls}>{db.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
          </div>
          <div><label className={labelCls}>Model</label><select value={poModelId} onChange={(e) => setPoModelId(e.target.value)} className={inputCls}>{db.models.map((m) => <option key={m.id} value={m.id}>{m.modelCode} — {m.deviceTypeLabel}</option>)}</select></div>
          <div className="grid grid-cols-3 gap-3">
            <div><label className={labelCls}>Qty</label><input type="number" min={1} value={poQty} onChange={(e) => setPoQty(Number(e.target.value))} className={inputCls} /></div>
            <div><label className={labelCls}>Unit Cost (INR)</label><input type="number" min={0} value={poUnitCost} onChange={(e) => setPoUnitCost(Number(e.target.value))} className={inputCls} /></div>
            <div><label className={labelCls}>Expected Date</label><input type="date" value={poExpected} onChange={(e) => setPoExpected(e.target.value)} className={inputCls} /></div>
          </div>
        </div>
      </Modal>

      {/* Receive PO Modal */}
      <Modal
        open={Boolean(rcvPoId)}
        onClose={() => setRcvPoId(null)}
        title="Receive Supplier PO"
        size="sm"
        footer={
          <>
            <button type="button" onClick={() => setRcvPoId(null)} className={btnSecondary}>Cancel</button>
            <button type="button" onClick={handleReceivePO} className={btnCyan}>Confirm Receipt</button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className={labelCls}>Goods Receipt Reference (GRN)</label>
            <input type="text" value={rcvRef} onChange={(e) => setRcvRef(e.target.value)} className={`${inputCls} font-mono`} />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <input type="checkbox" checked={rcvAddStock} onChange={(e) => setRcvAddStock(e.target.checked)} className="rounded" />
            Automatically register received serial units into Equipment Catalogue (In Stock)
          </label>
        </div>
      </Modal>
    </div>
  )
}
