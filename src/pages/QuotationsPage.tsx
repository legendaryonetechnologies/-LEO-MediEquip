import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Plus,
  Search,
  Download,
  FileText,
  Columns3,
  List,
  Building2,
  Trash2,
} from 'lucide-react'
import { useAppStore } from '@/store/useAppStore'
import { ROLES } from '@/lib/roles'
import {
  Card,
  EmptyState,
  PageHeader,
  StatusBadge,
  btnCyan,
  btnPrimary,
  btnSecondary,
  inputCls,
  labelCls,
} from '@/components/ui/primitives'
import { Modal } from '@/components/ui/Modal'
import { calculateQuoteTotals } from '@/lib/businessRules'
import { exportToCsv, formatDate, formatINR } from '@/lib/utils'
import type { QuoteStatus } from '@/types/domain'

const KANBAN_COLS: Array<{ status: QuoteStatus; label: string }> = [
  { status: 'draft', label: 'Draft' },
  { status: 'pending_approval', label: 'Pending Approval' },
  { status: 'approved', label: 'Approved' },
  { status: 'allocated', label: 'Serials Allocated' },
  { status: 'rejected', label: 'Rejected' },
]

export function QuotationsPage() {
  const navigate = useNavigate()
  const { db, addQuotation, addCustomer, pushToast } = useAppStore()
  const perms = ROLES[db.activeRole].permissions.quotations

  const [tab, setTab] = useState<'quotes' | 'customers'>('quotes')
  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')

  // Quote modal state
  const [quoteModalOpen, setQuoteModalOpen] = useState(false)
  const [customerId, setCustomerId] = useState(db.customers[0]?.id ?? '')
  const [branchId, setBranchId] = useState(db.branches[0]?.id ?? '')
  const [requirementNote, setRequirementNote] = useState('')
  const [validityDate, setValidityDate] = useState('2027-01-25')
  const [taxRatePercent, setTaxRatePercent] = useState(db.settings.defaultTaxRatePercent)
  const [lineItems, setLineItems] = useState<
    Array<{ modelId: string; qty: number; serviceAddOn: string; serviceAddOnAmount: number }>
  >([
    {
      modelId: db.models[0]?.id ?? '',
      qty: 1,
      serviceAddOn: db.settings.dictionaries.serviceAddOns[0]?.label ?? 'None',
      serviceAddOnAmount: db.settings.dictionaries.serviceAddOns[0]?.defaultFee ?? 0,
    },
  ])
  const [formError, setFormError] = useState('')

  // Customer modal state
  const [custModalOpen, setCustModalOpen] = useState(false)
  const [custAlias, setCustAlias] = useState('')
  const [custSite, setCustSite] = useState('')
  const [custCity, setCustCity] = useState('Chennai')
  const [custContact, setCustContact] = useState('')
  const [custPhone, setCustPhone] = useState('+91 98400 ')
  const [custCategory, setCustCategory] = useState<'Hospital' | 'Clinic' | 'Diagnostic Lab' | 'Social Institution' | 'Nursing Home'>('Hospital')

  const filteredQuotes = useMemo(() => {
    const q = search.trim().toLowerCase()
    return db.quotations
      .filter((qt) => {
        if (qt.archived) return false
        if (statusFilter !== 'all' && qt.status !== statusFilter) return false
        if (q) {
          return (
            qt.refId.toLowerCase().includes(q) ||
            qt.institutionAlias.toLowerCase().includes(q) ||
            qt.siteName.toLowerCase().includes(q) ||
            qt.requirementNote.toLowerCase().includes(q)
          )
        }
        return true
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }, [db.quotations, search, statusFilter])

  const livePreviewTotals = useMemo(() => {
    const resolved = lineItems.map((li, idx) => {
      const m = db.models.find((x) => x.id === li.modelId)
      return {
        id: `preview-${idx}`,
        modelId: li.modelId,
        modelCode: m?.modelCode ?? '',
        deviceTypeLabel: m?.deviceTypeLabel ?? '',
        qty: Math.max(0, li.qty),
        unitPriceSnapshot: m?.defaultPrice ?? 0,
        serviceAddOn: li.serviceAddOn,
        serviceAddOnAmount: Math.max(0, li.serviceAddOnAmount),
        allocatedSerialIds: [],
      }
    })
    return calculateQuoteTotals(resolved, taxRatePercent)
  }, [lineItems, taxRatePercent, db.models])

  const handleCreateQuote = (submitForApproval: boolean) => {
    if (!customerId) {
      setFormError('Select a customer institution.')
      return
    }
    if (lineItems.length === 0) {
      setFormError('Add at least one equipment line item.')
      return
    }
    const res = addQuotation({
      customerId,
      branchId,
      requirementNote: requirementNote || 'Equipment supply quote (DEMO).',
      lineItems,
      taxRatePercent,
      validityDate,
      submitForApproval,
    })
    if (!res.ok) {
      setFormError(res.error ?? 'Could not create quotation.')
      return
    }
    pushToast({
      title: submitForApproval ? 'Quotation submitted for approval' : 'Draft quotation saved',
      description: `${res.data?.refId} · ${formatINR(res.data?.quoteTotal ?? 0)}`,
      type: 'success',
    })
    setQuoteModalOpen(false)
    setRequirementNote('')
    setFormError('')
    if (res.data) navigate(`/quotations/${res.data.id}`)
  }

  const handleCreateCustomer = () => {
    if (!custAlias.trim() || !custSite.trim()) {
      pushToast({ title: 'Required fields missing', description: 'Enter institution alias and site name.', type: 'error' })
      return
    }
    const res = addCustomer({
      alias: custAlias.trim(),
      siteName: custSite.trim(),
      city: custCity.trim(),
      contactPersonAlias: custContact.trim() || 'Facility Coordinator (Demo)',
      contactPhone: custPhone.trim(),
      contactEmail: 'desk@institution.demo.example',
      gstinDemo: '33DEMO0000A1Z0',
      category: custCategory,
      notes: 'Synthetic demo profile.',
    })
    if (res.ok && res.data) {
      pushToast({ title: 'Institution added', description: res.data.alias, type: 'success' })
      setCustomerId(res.data.id)
      setCustModalOpen(false)
      setCustAlias('')
      setCustSite('')
      setCustContact('')
    }
  }

  const handleExport = () => {
    exportToCsv(
      'leo-mediequip-quotations.csv',
      ['Ref ID', 'Institution Alias', 'Site', 'Models / Qty', 'Service Add-on', 'Subtotal', 'Tax', 'Total (INR)', 'Validity', 'Status'],
      filteredQuotes.map((q) => [
        q.refId,
        q.institutionAlias,
        q.siteName,
        q.lineItems.map((l) => `${l.modelCode} x${l.qty}`).join('; '),
        q.serviceAddOnTotal,
        q.subtotal,
        q.taxAmount,
        q.quoteTotal,
        q.validityDate,
        q.status,
      ]),
    )
    pushToast({ title: 'Quotations exported', description: `${filteredQuotes.length} row(s).`, type: 'info' })
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Customers & Quotations"
        description="Build quotes from the manual catalogue, approve, and allocate serial-level stock atomically."
        actions={
          <>
            <button type="button" onClick={handleExport} className={btnSecondary}>
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
            {perms.create && (
              <>
                <button type="button" onClick={() => setCustModalOpen(true)} className={btnSecondary}>
                  <Building2 className="h-3.5 w-3.5" /> Add Institution
                </button>
                <button type="button" onClick={() => setQuoteModalOpen(true)} className={btnPrimary}>
                  <Plus className="h-3.5 w-3.5" /> New Quotation
                </button>
              </>
            )}
          </>
        }
      />

      {/* Tabs + Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setTab('quotes')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              tab === 'quotes' ? 'bg-navy-900 text-white dark:bg-cyan-600' : 'text-slate-600 hover:text-navy-900 dark:text-slate-300'
            }`}
          >
            Quotations ({db.quotations.filter((q) => !q.archived).length})
          </button>
          <button
            type="button"
            onClick={() => setTab('customers')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              tab === 'customers' ? 'bg-navy-900 text-white dark:bg-cyan-600' : 'text-slate-600 hover:text-navy-900 dark:text-slate-300'
            }`}
          >
            Institutions ({db.customers.filter((c) => !c.archived).length})
          </button>
        </div>

        {tab === 'quotes' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search quotes…"
                className={`${inputCls} pl-8 py-1.5 w-52`}
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="all">All Stages</option>
              <option value="draft">Draft</option>
              <option value="pending_approval">Pending Approval</option>
              <option value="approved">Approved</option>
              <option value="allocated">Allocated</option>
              <option value="rejected">Rejected</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <div className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-950">
              <button
                type="button"
                onClick={() => setViewMode('kanban')}
                className={`rounded-md p-1.5 ${viewMode === 'kanban' ? 'bg-white text-navy-900 shadow-2xs dark:bg-slate-800 dark:text-cyan-300' : 'text-slate-500'}`}
                title="Pipeline Kanban"
              >
                <Columns3 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`rounded-md p-1.5 ${viewMode === 'table' ? 'bg-white text-navy-900 shadow-2xs dark:bg-slate-800 dark:text-cyan-300' : 'text-slate-500'}`}
                title="Table view"
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {tab === 'customers' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {db.customers.map((c) => {
            const qCount = db.quotations.filter((q) => q.customerId === c.id).length
            const astCount = db.assets.filter((a) => a.customerId === c.id).length
            return (
              <Card key={c.id} className="asset-card-accent p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-[10px] font-bold text-cyan-700 dark:text-cyan-400">
                      {c.refId} · {c.category}
                    </div>
                    <h3 className="text-sm font-bold text-navy-900 dark:text-white">{c.alias}</h3>
                    <div className="text-xs text-slate-500">{c.siteName}, {c.city}</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-2.5 text-[11px] dark:bg-slate-950/50">
                  <div>
                    <span className="text-slate-400">Contact Alias</span>
                    <div className="font-semibold truncate">{c.contactPersonAlias}</div>
                  </div>
                  <div>
                    <span className="text-slate-400">Phone (Demo)</span>
                    <div className="font-mono font-semibold">{c.contactPhone}</div>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-500 dark:border-slate-800">
                  <span>{qCount} quote(s) · {astCount} installed asset(s)</span>
                  <span className="font-mono text-[10px]">{c.gstinDemo}</span>
                </div>
              </Card>
            )
          })}
        </div>
      ) : filteredQuotes.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-6 w-6" />}
          title="No quotations found"
          description="Create a quotation from the manual equipment catalogue to begin the supply workflow."
          action={
            perms.create ? (
              <button type="button" onClick={() => setQuoteModalOpen(true)} className={btnPrimary}>
                <Plus className="h-3.5 w-3.5" /> New Quotation
              </button>
            ) : undefined
          }
        />
      ) : viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
          {KANBAN_COLS.map((col) => {
            const colItems = filteredQuotes.filter((q) => q.status === col.status)
            return (
              <div
                key={col.status}
                className="flex flex-col rounded-2xl border border-slate-200/80 bg-slate-100/70 p-2.5 dark:border-slate-800 dark:bg-slate-900/60"
              >
                <div className="mb-2 flex items-center justify-between px-1">
                  <span className="text-xs font-bold text-navy-900 dark:text-white">{col.label}</span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-600 shadow-2xs dark:bg-slate-800 dark:text-slate-300">
                    {colItems.length}
                  </span>
                </div>
                <div className="space-y-2">
                  {colItems.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 py-6 text-center text-[11px] text-slate-400 dark:border-slate-700">
                      Empty
                    </div>
                  ) : (
                    colItems.map((q) => (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => navigate(`/quotations/${q.id}`)}
                        className="w-full rounded-xl border border-slate-200 bg-white p-3 text-left shadow-2xs transition hover:border-cyan-400 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[11px] font-bold text-cyan-700 dark:text-cyan-400">
                            {q.refId}
                          </span>
                          <span className="text-[10px] text-slate-400">{formatDate(q.validityDate, 'dd MMM')}</span>
                        </div>
                        <div className="mt-1 text-xs font-bold text-navy-900 dark:text-white line-clamp-1">
                          {q.institutionAlias}
                        </div>
                        <div className="text-[11px] text-slate-500 line-clamp-1">{q.siteName}</div>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {q.lineItems.map((li) => (
                            <span
                              key={li.id}
                              className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                            >
                              {li.modelCode} ×{li.qty}
                            </span>
                          ))}
                        </div>
                        <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                          <span className="text-slate-400 text-[10px]">Total</span>
                          <span className="font-bold text-navy-900 tabular-nums dark:text-white">
                            {formatINR(q.quoteTotal)}
                          </span>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                <tr>
                  <th className="px-4 py-3">Ref ID</th>
                  <th className="px-4 py-3">Institution Alias</th>
                  <th className="px-4 py-3">Site</th>
                  <th className="px-4 py-3">Model / Qty</th>
                  <th className="px-4 py-3 text-right">Service Add-on</th>
                  <th className="px-4 py-3 text-right">Quote Total</th>
                  <th className="px-4 py-3">Validity</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredQuotes.map((q) => (
                  <tr key={q.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono font-bold text-cyan-700 dark:text-cyan-400">{q.refId}</td>
                    <td className="px-4 py-3 font-semibold text-navy-900 dark:text-white">{q.institutionAlias}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{q.siteName}</td>
                    <td className="px-4 py-3">
                      {q.lineItems.map((l) => `${l.modelCode} ×${l.qty}`).join(', ')}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                      {formatINR(q.serviceAddOnTotal)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-navy-900 dark:text-white">
                      {formatINR(q.quoteTotal)}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {formatDate(q.validityDate, db.settings.dateFormat)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={q.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => navigate(`/quotations/${q.id}`)}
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
      )}

      {/* New Quotation Modal */}
      <Modal
        open={quoteModalOpen}
        onClose={() => setQuoteModalOpen(false)}
        title="Build Customer Quotation"
        subtitle="Administrative price quotation from manual catalogue. No clinical suitability certification."
        size="lg"
        footer={
          <>
            <button type="button" onClick={() => setQuoteModalOpen(false)} className={btnSecondary}>
              Cancel
            </button>
            <button type="button" onClick={() => handleCreateQuote(false)} className={btnSecondary}>
              Save Draft
            </button>
            <button type="button" onClick={() => handleCreateQuote(true)} className={btnCyan}>
              Submit for Approval
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className={labelCls}>Customer Institution *</label>
              <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className={inputCls}>
                {db.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.alias} — {c.siteName} ({c.city})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Branch</label>
              <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className={inputCls}>
                {db.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Valid Until</label>
              <input
                type="date"
                value={validityDate}
                onChange={(e) => setValidityDate(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Demo GST / Tax Rate (%)</label>
              <input
                type="number"
                min={0}
                max={28}
                value={taxRatePercent}
                onChange={(e) => setTaxRatePercent(Number(e.target.value))}
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className={labelCls}>Equipment Line Items</label>
              <button
                type="button"
                onClick={() =>
                  setLineItems([
                    ...lineItems,
                    {
                      modelId: db.models[0]?.id ?? '',
                      qty: 1,
                      serviceAddOn: 'None',
                      serviceAddOnAmount: 0,
                    },
                  ])
                }
                className="text-xs font-semibold text-cyan-700 hover:underline"
              >
                + Add Line
              </button>
            </div>
            <div className="space-y-2">
              {lineItems.map((li, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-950/50"
                >
                  <div className="sm:col-span-5">
                    <label className="text-[10px] font-semibold text-slate-500">Model</label>
                    <select
                      value={li.modelId}
                      onChange={(e) => {
                        const next = [...lineItems]
                        next[idx].modelId = e.target.value
                        setLineItems(next)
                      }}
                      className={`${inputCls} py-1.5 text-xs`}
                    >
                      {db.models.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.modelCode} — {m.deviceTypeLabel} ({formatINR(m.defaultPrice)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[10px] font-semibold text-slate-500">Qty</label>
                    <input
                      type="number"
                      min={1}
                      value={li.qty}
                      onChange={(e) => {
                        const next = [...lineItems]
                        next[idx].qty = Math.max(1, Number(e.target.value))
                        setLineItems(next)
                      }}
                      className={`${inputCls} py-1.5 text-xs`}
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="text-[10px] font-semibold text-slate-500">Service Add-on</label>
                    <select
                      value={li.serviceAddOn}
                      onChange={(e) => {
                        const next = [...lineItems]
                        const label = e.target.value
                        const preset = db.settings.dictionaries.serviceAddOns.find((a) => a.label === label)
                        next[idx].serviceAddOn = label
                        next[idx].serviceAddOnAmount = preset?.defaultFee ?? 0
                        setLineItems(next)
                      }}
                      className={`${inputCls} py-1.5 text-xs`}
                    >
                      <option value="None">None (₹0)</option>
                      {db.settings.dictionaries.serviceAddOns.map((a) => (
                        <option key={a.label} value={a.label}>
                          {a.label} ({formatINR(a.defaultFee)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    {lineItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setLineItems(lineItems.filter((_, i) => i !== idx))}
                        className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                        title="Remove line"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className={labelCls}>Requirement Note</label>
            <textarea
              rows={2}
              value={requirementNote}
              onChange={(e) => setRequirementNote(e.target.value)}
              placeholder="Staff-entered requirement note or delivery window preference…"
              className={inputCls}
            />
          </div>

          <div className="rounded-xl border border-cyan-200 bg-cyan-50/50 p-3 text-xs space-y-1 dark:border-cyan-900 dark:bg-cyan-950/30">
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-300">Equipment Subtotal</span>
              <span className="font-semibold tabular-nums">{formatINR(livePreviewTotals.subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-300">Service Add-ons</span>
              <span className="font-semibold tabular-nums">{formatINR(livePreviewTotals.serviceAddOnTotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-300">Demo Tax ({taxRatePercent}%)</span>
              <span className="font-semibold tabular-nums">{formatINR(livePreviewTotals.taxAmount)}</span>
            </div>
            <div className="flex justify-between border-t border-cyan-200/80 pt-1.5 font-bold text-navy-900 dark:border-cyan-800 dark:text-white">
              <span>Estimated Quote Total</span>
              <span className="tabular-nums">{formatINR(livePreviewTotals.quoteTotal)}</span>
            </div>
          </div>
        </div>
      </Modal>

      {/* Add Institution Modal */}
      <Modal
        open={custModalOpen}
        onClose={() => setCustModalOpen(false)}
        title="Add Fictional Institution Alias"
        subtitle="Use synthetic labels only — never enter real patient or sensitive personal details."
        size="sm"
        footer={
          <>
            <button type="button" onClick={() => setCustModalOpen(false)} className={btnSecondary}>
              Cancel
            </button>
            <button type="button" onClick={handleCreateCustomer} className={btnPrimary}>
              Save Institution
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className={labelCls}>Institution Alias *</label>
            <input type="text" value={custAlias} onChange={(e) => setCustAlias(e.target.value)} placeholder="e.g. Kaveri Trust Clinic (Demo)" className={inputCls} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Site Name *</label>
              <input type="text" value={custSite} onChange={(e) => setCustSite(e.target.value)} placeholder="Velachery Wing" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>City</label>
              <input type="text" value={custCity} onChange={(e) => setCustCity(e.target.value)} className={inputCls} />
            </div>
          </div>
          <div>
            <label className={labelCls}>Category</label>
            <select value={custCategory} onChange={(e) => setCustCategory(e.target.value as typeof custCategory)} className={inputCls}>
              <option value="Hospital">Hospital</option>
              <option value="Clinic">Clinic</option>
              <option value="Diagnostic Lab">Diagnostic Lab</option>
              <option value="Social Institution">Social Institution</option>
              <option value="Nursing Home">Nursing Home</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Contact Alias</label>
              <input type="text" value={custContact} onChange={(e) => setCustContact(e.target.value)} placeholder="Mr. Ramesh (Demo)" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Demo Phone</label>
              <input type="text" value={custPhone} onChange={(e) => setCustPhone(e.target.value)} className={inputCls} />
            </div>
          </div>
        </div>
      </Modal>
    </div>
  )
}
