import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { LayoutGrid, List, Search, Download, ShieldCheck, Plus, Eye } from 'lucide-react'
import { useAppStore } from '@/store/useAppStore'
import { ROLES } from '@/lib/roles'
import {
  Card,
  EmptyState,
  PageHeader,
  StatusBadge,
  btnPrimary,
  btnSecondary,
  inputCls,
  labelCls,
} from '@/components/ui/primitives'
import { Modal } from '@/components/ui/Modal'
import {
  deriveWarrantyStatus,
  getDaysUntil,
  getNextServiceReminderDate,
  getWarrantyProgress,
} from '@/lib/businessRules'
import { exportToCsv, formatDate } from '@/lib/utils'

export function AssetsPage() {
  const navigate = useNavigate()
  const { db, addAssetManual, pushToast } = useAppStore()
  const perms = ROLES[db.activeRole].permissions.assets

  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [modalOpen, setModalOpen] = useState(false)

  const [customerAssetId, setCustomerAssetId] = useState('')
  const [serialRecordId, setSerialRecordId] = useState(db.equipment[0]?.id ?? '')
  const [customerId, setCustomerId] = useState(db.customers[0]?.id ?? '')
  const [installedSite, setInstalledSite] = useState('')
  const [warrantyStart, setWarrantyStart] = useState('2026-12-26')
  const [warrantyEnd, setWarrantyEnd] = useState('2028-12-26')
  const [serviceIntervalMonths, setServiceIntervalMonths] = useState(db.settings.defaultServiceIntervalMonths)
  const [docNote, setDocNote] = useState('')

  const enriched = useMemo(() => {
    const q = search.trim().toLowerCase()
    return db.assets
      .filter((a) => !a.archived)
      .map((a) => {
        const derivedStatus = deriveWarrantyStatus(a, db.settings.warrantyExpiryWarningDays)
        const daysLeft = getDaysUntil(a.warrantyEnd)
        const progress = getWarrantyProgress(a.warrantyStart, a.warrantyEnd)
        const nextService = getNextServiceReminderDate(a)
        return { ...a, derivedStatus, daysLeft, progress, nextService }
      })
      .filter((a) => {
        if (statusFilter !== 'all' && a.derivedStatus !== statusFilter) return false
        if (q) {
          return (
            a.refId.toLowerCase().includes(q) ||
            a.customerAssetId.toLowerCase().includes(q) ||
            a.serialNumber.toLowerCase().includes(q) ||
            a.institutionAlias.toLowerCase().includes(q) ||
            a.installedSite.toLowerCase().includes(q)
          )
        }
        return true
      })
  }, [db.assets, db.settings.warrantyExpiryWarningDays, search, statusFilter])

  const handleSave = () => {
    const eq = db.equipment.find((e) => e.id === serialRecordId)
    const cust = db.customers.find((c) => c.id === customerId)
    if (!eq || !cust) return
    const res = addAssetManual({
      customerAssetId,
      serialRecordId,
      customerId,
      installedSite: installedSite || cust.siteName,
      branchId: eq.branchId,
      warrantyStart,
      warrantyEnd,
      supplierLabel: eq.supplierName,
      serviceIntervalMonths,
      documentationNote: docNote,
    })
    if (!res.ok) {
      pushToast({ title: 'Could not register asset', description: res.error, type: 'error' })
      return
    }
    pushToast({ title: 'Asset registered', description: res.data?.refId, type: 'success' })
    setModalOpen(false)
    setCustomerAssetId('')
    setDocNote('')
  }

  const handleExport = () => {
    exportToCsv(
      'leo-mediequip-asset-warranty-register.csv',
      ['Ref ID', 'Customer Asset ID', 'Serial', 'Institution', 'Site', 'Warranty Start', 'Warranty End', 'Next Service Reminder', 'Status'],
      enriched.map((a) => [
        a.refId,
        a.customerAssetId,
        a.serialNumber,
        a.institutionAlias,
        a.installedSite,
        a.warrantyStart,
        a.warrantyEnd,
        a.nextService,
        a.derivedStatus,
      ]),
    )
    pushToast({ title: 'Asset register exported', type: 'info' })
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Asset & Warranty Register"
        description="Trace installed serial units, warranty validity windows, and configurable service reminder dates."
        actions={
          <>
            <button type="button" onClick={handleExport} className={btnSecondary}>
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
            {perms.create && (
              <button type="button" onClick={() => setModalOpen(true)} className={btnPrimary}>
                <Plus className="h-3.5 w-3.5" /> Register Asset
              </button>
            )}
          </>
        }
      />

      <Card className="p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer asset ID, serial, institution, site…"
            className={`${inputCls} pl-9`}
          />
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Warranty</option>
            <option value="expiring_soon">Expiring Soon</option>
            <option value="expired">Expired</option>
            <option value="under_service">Under Service</option>
          </select>
          <div className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-950">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`rounded-md p-1.5 ${viewMode === 'cards' ? 'bg-white text-navy-900 shadow-2xs dark:bg-slate-800 dark:text-cyan-300' : 'text-slate-500'}`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`rounded-md p-1.5 ${viewMode === 'table' ? 'bg-white text-navy-900 shadow-2xs dark:bg-slate-800 dark:text-cyan-300' : 'text-slate-500'}`}
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </Card>

      {enriched.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="h-6 w-6" />}
          title="No assets match your filters"
          description="Assets are created automatically when installation handovers are completed, or can be registered manually."
        />
      ) : viewMode === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {enriched.map((a) => (
            <div
              key={a.id}
              className="asset-card-accent rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs transition hover:border-cyan-400 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 flex flex-col"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-[10px] font-bold text-cyan-700 dark:text-cyan-400">
                    {a.refId} · Tag: {a.customerAssetId}
                  </div>
                  <h3 className="mt-0.5 text-sm font-bold text-navy-900 dark:text-white">
                    {a.deviceTypeLabel} ({a.modelCode})
                  </h3>
                  <div className="font-mono text-[11px] text-slate-500">{a.serialNumber}</div>
                </div>
                <StatusBadge status={a.derivedStatus} />
              </div>

              <div className="mt-3 text-xs text-slate-600 dark:text-slate-300">
                <div className="font-semibold text-navy-900 dark:text-slate-100">{a.institutionAlias}</div>
                <div className="text-[11px] text-slate-500">{a.installedSite}</div>
              </div>

              <div className="mt-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between text-[11px] mb-1.5">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">Warranty Window</span>
                  <span
                    className={`font-bold tabular-nums ${
                      a.derivedStatus === 'expired'
                        ? 'text-rose-600'
                        : a.derivedStatus === 'expiring_soon'
                        ? 'text-amber-600'
                        : 'text-emerald-600'
                    }`}
                  >
                    {a.daysLeft === null
                      ? '—'
                      : a.daysLeft < 0
                      ? `Expired ${Math.abs(a.daysLeft)}d ago`
                      : `${a.daysLeft}d left`}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full ${
                      a.derivedStatus === 'expired'
                        ? 'bg-rose-500'
                        : a.derivedStatus === 'expiring_soon'
                        ? 'bg-amber-500'
                        : 'bg-cyan-600'
                    }`}
                    style={{ width: `${a.progress}%` }}
                  />
                </div>
                <div className="mt-1.5 flex justify-between text-[10px] text-slate-500 tabular-nums">
                  <span>{formatDate(a.warrantyStart, db.settings.dateFormat)}</span>
                  <span>{formatDate(a.warrantyEnd, db.settings.dateFormat)}</span>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between text-[11px]">
                <span className="text-slate-500">
                  Next Reminder ({a.serviceIntervalMonths}m):{' '}
                  <strong className="text-navy-900 dark:text-white">{formatDate(a.nextService, db.settings.dateFormat)}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => navigate(`/assets/${a.id}`)}
                  className="inline-flex items-center gap-1 font-semibold text-cyan-700 hover:underline dark:text-cyan-400"
                >
                  <Eye className="h-3.5 w-3.5" /> Trace
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                <tr>
                  <th className="px-4 py-3">Ref ID</th>
                  <th className="px-4 py-3">Customer Asset ID</th>
                  <th className="px-4 py-3">Serial</th>
                  <th className="px-4 py-3">Installed Site</th>
                  <th className="px-4 py-3">Warranty Start / End</th>
                  <th className="px-4 py-3">Service Reminder</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {enriched.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono font-bold text-cyan-700 dark:text-cyan-400">{a.refId}</td>
                    <td className="px-4 py-3 font-mono font-semibold">{a.customerAssetId}</td>
                    <td className="px-4 py-3 font-mono">{a.serialNumber}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-navy-900 dark:text-white">{a.institutionAlias}</div>
                      <div className="text-[11px] text-slate-500">{a.installedSite}</div>
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      {formatDate(a.warrantyStart, 'dd MMM yy')} → {formatDate(a.warrantyEnd, 'dd MMM yy')}
                    </td>
                    <td className="px-4 py-3">{formatDate(a.nextService, db.settings.dateFormat)}</td>
                    <td className="px-4 py-3"><StatusBadge status={a.derivedStatus} /></td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => navigate(`/assets/${a.id}`)}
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Register Asset & Warranty Entry"
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondary}>
              Cancel
            </button>
            <button type="button" onClick={handleSave} className={btnPrimary}>
              Save Asset
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Customer Asset Tag</label>
              <input type="text" value={customerAssetId} onChange={(e) => setCustomerAssetId(e.target.value)} placeholder="e.g. ACF-ICU-09" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Linked Serial Unit</label>
              <select value={serialRecordId} onChange={(e) => setSerialRecordId(e.target.value)} className={inputCls}>
                {db.equipment.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.serialNumber} ({e.modelCode})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Institution Alias</label>
              <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className={inputCls}>
                {db.customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.alias}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Installed Site</label>
              <input type="text" value={installedSite} onChange={(e) => setInstalledSite(e.target.value)} placeholder="Ward / Block" className={inputCls} />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={labelCls}>Warranty Start</label>
              <input type="date" value={warrantyStart} onChange={(e) => setWarrantyStart(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Warranty End</label>
              <input type="date" value={warrantyEnd} onChange={(e) => setWarrantyEnd(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Service Interval (mo)</label>
              <input type="number" min={1} value={serviceIntervalMonths} onChange={(e) => setServiceIntervalMonths(Number(e.target.value))} className={inputCls} />
            </div>
          </div>
          <div>
            <label className={labelCls}>Documentation Note</label>
            <textarea rows={2} value={docNote} onChange={(e) => setDocNote(e.target.value)} className={inputCls} />
          </div>
        </div>
      </Modal>
    </div>
  )
}
