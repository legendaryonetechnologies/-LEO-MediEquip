import { useMemo, useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  LayoutGrid,
  List,
  Plus,
  Search,
  Download,
  Upload,
  Package,
  Copy,
  Archive,
  RotateCcw,
  Eye,
  Edit3,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  AlertCircle,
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
import { ConfirmDialog, Modal } from '@/components/ui/Modal'
import { exportToCsv, formatDate, formatINR } from '@/lib/utils'
import type { EquipmentSerial } from '@/types/domain'

const PAGE_SIZE = 8

export function EquipmentPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { db, addEquipment, updateEquipment, archiveEquipment, duplicateEquipment, bulkImportEquipment, pushToast } =
    useAppStore()
  const perms = ROLES[db.activeRole].permissions.equipment

  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>(searchParams.get('status') ?? 'active_all')
  const [typeFilter, setTypeFilter] = useState<string>('all')
  const [branchFilter, setBranchFilter] = useState<string>('all')
  const [sortBy, setSortBy] = useState<'updatedAt' | 'price' | 'purchaseDate' | 'serialNumber'>('updatedAt')
  const [page, setPage] = useState(1)

  // Modal state
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<EquipmentSerial | null>(null)
  const [archiveTarget, setArchiveTarget] = useState<EquipmentSerial | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [importText, setImportText] = useState(
    'modelCode,deviceTypeLabel,manufacturerLabel,serialNumber,capacityValue,capacityUnit,purchaseDate,warrantyMonths,price,branchCode,supplierName,notes\nKMS-PM500,Patient Monitor,Kaveri MedSystems,KMS-26-PM500-0991,12.1,inch display,2026-12-26,24,78000,CHN,Kaveri MedSystems Pvt Ltd (Demo),Sample CSV import unit',
  )

  // Form fields
  const [modelId, setModelId] = useState(db.models[0]?.id ?? '')
  const [serialNumber, setSerialNumber] = useState('')
  const [purchaseDate, setPurchaseDate] = useState('2026-12-26')
  const [warrantyMonths, setWarrantyMonths] = useState(24)
  const [price, setPrice] = useState(78000)
  const [branchId, setBranchId] = useState(db.branches[0]?.id ?? '')
  const [supplierName, setSupplierName] = useState(db.settings.dictionaries.suppliers[0] ?? '')
  const [notes, setNotes] = useState('')
  const [formError, setFormError] = useState('')

  useEffect(() => {
    const paramStatus = searchParams.get('status')
    if (paramStatus) setStatusFilter(paramStatus)
  }, [searchParams])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = db.equipment.filter((eq) => {
      if (statusFilter === 'active_all' && eq.stockStatus === 'archived') return false
      if (statusFilter !== 'all' && statusFilter !== 'active_all' && eq.stockStatus !== statusFilter) return false
      if (typeFilter !== 'all' && eq.deviceTypeLabel !== typeFilter) return false
      if (branchFilter !== 'all' && eq.branchId !== branchFilter) return false
      if (q) {
        return (
          eq.refId.toLowerCase().includes(q) ||
          eq.serialNumber.toLowerCase().includes(q) ||
          eq.modelCode.toLowerCase().includes(q) ||
          eq.deviceTypeLabel.toLowerCase().includes(q) ||
          eq.manufacturerLabel.toLowerCase().includes(q)
        )
      }
      return true
    })

    return list.sort((a, b) => {
      if (sortBy === 'price') return b.price - a.price
      if (sortBy === 'serialNumber') return a.serialNumber.localeCompare(b.serialNumber)
      if (sortBy === 'purchaseDate') return b.purchaseDate.localeCompare(a.purchaseDate)
      return b.updatedAt.localeCompare(a.updatedAt)
    })
  }, [db.equipment, search, statusFilter, typeFilter, branchFilter, sortBy])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const summary = useMemo(() => {
    const active = db.equipment.filter((e) => e.stockStatus !== 'archived')
    return {
      total: active.length,
      inStock: active.filter((e) => e.stockStatus === 'in_stock').length,
      reserved: active.filter((e) => e.stockStatus === 'reserved').length,
      installed: active.filter((e) => e.stockStatus === 'installed').length,
      underService: active.filter((e) => e.stockStatus === 'under_service').length,
      value: active.filter((e) => e.stockStatus === 'in_stock').reduce((s, e) => s + e.price, 0),
    }
  }, [db.equipment])

  const openCreate = () => {
    setEditing(null)
    const defaultModel = db.models[0]
    setModelId(defaultModel?.id ?? '')
    setSerialNumber('')
    setPurchaseDate('2026-12-26')
    setWarrantyMonths(defaultModel?.defaultWarrantyMonths ?? 24)
    setPrice(defaultModel?.defaultPrice ?? 0)
    setBranchId(db.branches[0]?.id ?? '')
    setSupplierName(db.settings.dictionaries.suppliers[0] ?? '')
    setNotes('')
    setFormError('')
    setFormOpen(true)
  }

  const openEdit = (eq: EquipmentSerial) => {
    setEditing(eq)
    setModelId(eq.modelId)
    setSerialNumber(eq.serialNumber)
    setPurchaseDate(eq.purchaseDate)
    setWarrantyMonths(eq.warrantyMonths)
    setPrice(eq.price)
    setBranchId(eq.branchId)
    setSupplierName(eq.supplierName)
    setNotes(eq.notes)
    setFormError('')
    setFormOpen(true)
  }

  const handleModelChange = (nextModelId: string) => {
    setModelId(nextModelId)
    if (!editing) {
      const m = db.models.find((x) => x.id === nextModelId)
      if (m) {
        setPrice(m.defaultPrice)
        setWarrantyMonths(m.defaultWarrantyMonths)
      }
    }
  }

  const handleSave = () => {
    if (!serialNumber.trim()) {
      setFormError('Serial number is required.')
      return
    }
    if (price < 0 || warrantyMonths < 0) {
      setFormError('Price and warranty months must be non-negative.')
      return
    }
    if (editing) {
      const res = updateEquipment(editing.id, {
        serialNumber,
        purchaseDate,
        warrantyMonths,
        price,
        branchId,
        supplierName,
        notes,
      })
      if (!res.ok) {
        setFormError(res.error ?? 'Failed to update record.')
        return
      }
      pushToast({ title: 'Equipment updated', description: serialNumber, type: 'success' })
    } else {
      const res = addEquipment({
        modelId,
        serialNumber,
        purchaseDate,
        warrantyMonths,
        price,
        branchId,
        supplierName,
        notes,
      })
      if (!res.ok) {
        setFormError(res.error ?? 'Failed to register serial unit.')
        return
      }
      pushToast({
        title: 'Serial unit registered',
        description: `${res.data?.refId} · ${res.data?.serialNumber}`,
        type: 'success',
      })
    }
    setFormOpen(false)
  }

  // Parse CSV import preview
  const importPreview = useMemo(() => {
    const lines = importText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
    if (lines.length < 2) return []
    const existing = new Set(db.equipment.map((e) => e.serialNumber.toLowerCase()))
    return lines.slice(1).map((line, idx) => {
      const cols = line.split(',').map((c) => c.trim())
      const serial = cols[3] ?? ''
      const dup = existing.has(serial.toLowerCase())
      const valid = Boolean(cols[0] && serial && !dup)
      return {
        rowNum: idx + 2,
        modelCode: cols[0] ?? '',
        deviceTypeLabel: cols[1] ?? '',
        manufacturerLabel: cols[2] ?? '',
        serialNumber: serial,
        capacityValue: Number(cols[4] ?? 1),
        capacityUnit: cols[5] ?? 'unit',
        purchaseDate: cols[6] ?? '2026-12-26',
        warrantyMonths: Number(cols[7] ?? 24),
        price: Number(cols[8] ?? 0),
        branchCode: cols[9] ?? 'CHN',
        supplierName: cols[10] ?? db.settings.dictionaries.suppliers[0],
        notes: cols[11] ?? '',
        error: !cols[0] ? 'Missing modelCode' : !serial ? 'Missing serialNumber' : dup ? 'Duplicate serial in registry' : '',
        valid,
      }
    })
  }, [importText, db.equipment, db.settings.dictionaries.suppliers])

  const handleConfirmImport = () => {
    const validRows = importPreview.filter((r) => r.valid)
    const res = bulkImportEquipment(validRows)
    if (!res.ok) {
      pushToast({ title: 'Import failed', description: res.error, type: 'error' })
      return
    }
    pushToast({
      title: 'CSV import completed',
      description: `Added ${res.data?.added ?? 0} serial unit(s), skipped ${res.data?.skipped ?? 0}.`,
      type: 'success',
    })
    setImportOpen(false)
  }

  const handleExportCsv = () => {
    exportToCsv(
      'leo-mediequip-equipment-serials.csv',
      ['Ref ID', 'Model Code', 'Device Type', 'Manufacturer', 'Serial Number', 'Spec/Capacity', 'Purchase Date', 'Warranty (mo)', 'Price (INR)', 'Status', 'Branch'],
      filtered.map((e) => [
        e.refId,
        e.modelCode,
        e.deviceTypeLabel,
        e.manufacturerLabel,
        e.serialNumber,
        `${e.capacityValue} ${e.capacityUnit}`,
        e.purchaseDate,
        e.warrantyMonths,
        e.price,
        e.stockStatus,
        db.branches.find((b) => b.id === e.branchId)?.name ?? e.branchId,
      ]),
    )
    pushToast({ title: 'Exported CSV', description: `${filtered.length} record(s) downloaded.`, type: 'info' })
  }

  const getBranchName = (id: string) => db.branches.find((b) => b.id === id)?.code ?? id

  return (
    <div className="space-y-4">
      <PageHeader
        title="Equipment Catalogue & Serials"
        description="Serial-level inventory registry and model specifications as entered. Administrative tracking only."
        badge={
          <span className="rounded-full bg-navy-50 px-2.5 py-0.5 text-[11px] font-bold text-navy-800 dark:bg-navy-800 dark:text-cyan-300">
            {summary.total} Active Units
          </span>
        }
        actions={
          <>
            <button type="button" onClick={handleExportCsv} className={btnSecondary}>
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
            {perms.create && (
              <>
                <button type="button" onClick={() => setImportOpen(true)} className={btnSecondary}>
                  <Upload className="h-3.5 w-3.5" /> Import CSV
                </button>
                <button type="button" onClick={openCreate} className={btnPrimary}>
                  <Plus className="h-3.5 w-3.5" /> Register Serial
                </button>
              </>
            )}
          </>
        }
      />

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          { label: 'In Stock', value: summary.inStock, status: 'in_stock', tone: 'text-emerald-600' },
          { label: 'Reserved', value: summary.reserved, status: 'reserved', tone: 'text-cyan-600' },
          { label: 'Installed', value: summary.installed, status: 'installed', tone: 'text-navy-800 dark:text-slate-100' },
          { label: 'Under Service', value: summary.underService, status: 'under_service', tone: 'text-amber-600' },
          { label: 'In-Stock Value', value: formatINR(summary.value), status: 'in_stock', tone: 'text-navy-900 dark:text-cyan-300' },
        ].map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => {
              setStatusFilter(s.status)
              setPage(1)
            }}
            className="rounded-xl border border-slate-200/90 bg-white px-3.5 py-2.5 text-left transition hover:border-cyan-400 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="text-[11px] font-medium text-slate-500">{s.label}</div>
            <div className={`mt-0.5 font-display text-lg font-bold tabular-nums ${s.tone}`}>{s.value}</div>
          </button>
        ))}
      </div>

      {/* Filters & View Switcher */}
      <Card className="p-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Search ref ID, serial number, model code, manufacturer…"
              className={`${inputCls} pl-9`}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(1)
              }}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
              aria-label="Filter by stock status"
            >
              <option value="active_all">All Active Stock</option>
              <option value="in_stock">In Stock</option>
              <option value="reserved">Reserved</option>
              <option value="installed">Installed</option>
              <option value="under_service">Under Service</option>
              <option value="archived">Archived</option>
              <option value="all">Include Archived</option>
            </select>

            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value)
                setPage(1)
              }}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
              aria-label="Filter by device type"
            >
              <option value="all">All Device Types</option>
              {Array.from(new Set(db.equipment.map((e) => e.deviceTypeLabel))).map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            <select
              value={branchFilter}
              onChange={(e) => {
                setBranchFilter(e.target.value)
                setPage(1)
              }}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
              aria-label="Filter by branch"
            >
              <option value="all">All Branches</option>
              {db.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
              aria-label="Sort equipment"
            >
              <option value="updatedAt">Sort: Recently Updated</option>
              <option value="serialNumber">Sort: Serial Number</option>
              <option value="purchaseDate">Sort: Purchase Date</option>
              <option value="price">Sort: Price (High → Low)</option>
            </select>

            <div className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-950">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`rounded-md p-1.5 ${viewMode === 'cards' ? 'bg-white text-navy-900 shadow-2xs dark:bg-slate-800 dark:text-cyan-300' : 'text-slate-500'}`}
                aria-label="Serial-level card view"
                title="Serial-level asset cards"
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`rounded-md p-1.5 ${viewMode === 'table' ? 'bg-white text-navy-900 shadow-2xs dark:bg-slate-800 dark:text-cyan-300' : 'text-slate-500'}`}
                aria-label="Table view"
                title="Table view"
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </Card>

      {/* Content */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<Package className="h-6 w-6" />}
          title="No equipment serials match your filters"
          description="Try clearing search criteria or register a new serial unit into the catalogue."
          action={
            perms.create ? (
              <button type="button" onClick={openCreate} className={btnPrimary}>
                <Plus className="h-3.5 w-3.5" /> Register Serial
              </button>
            ) : undefined
          }
        />
      ) : viewMode === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {paginated.map((eq) => (
            <div
              key={eq.id}
              className="asset-card-accent flex flex-col rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs transition hover:border-cyan-400 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-[10px] font-bold text-cyan-700 dark:text-cyan-400">
                    {eq.refId} · {getBranchName(eq.branchId)}
                  </span>
                  <h3 className="mt-0.5 text-sm font-bold text-navy-900 dark:text-white leading-snug">
                    {eq.deviceTypeLabel}
                  </h3>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {eq.manufacturerLabel} · {eq.modelCode}
                  </div>
                </div>
                <StatusBadge status={eq.stockStatus} />
              </div>

              <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2 border border-slate-100 dark:bg-slate-950/60 dark:border-slate-800">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                  Serial Number
                </div>
                <div className="font-mono text-xs font-semibold text-navy-900 dark:text-cyan-300 truncate">
                  {eq.serialNumber}
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <span className="text-slate-400">Spec Label</span>
                  <div className="font-semibold text-slate-700 dark:text-slate-200">
                    {eq.capacityValue} {eq.capacityUnit}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">Warranty</span>
                  <div className="font-semibold text-slate-700 dark:text-slate-200">
                    {eq.warrantyMonths} months
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">Purchased</span>
                  <div className="font-semibold text-slate-700 dark:text-slate-200">
                    {formatDate(eq.purchaseDate, db.settings.dateFormat)}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">Unit Price</span>
                  <div className="font-bold text-navy-900 dark:text-white tabular-nums">
                    {formatINR(eq.price)}
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/equipment/${eq.id}`)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-400"
                >
                  <Eye className="h-3.5 w-3.5" /> View Details
                </button>
                <div className="flex items-center gap-1">
                  {perms.edit && (
                    <button
                      type="button"
                      onClick={() => openEdit(eq)}
                      className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-navy-900 dark:hover:bg-slate-800"
                      title="Edit serial"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {perms.create && (
                    <button
                      type="button"
                      onClick={() => {
                        const res = duplicateEquipment(eq.id)
                        if (res.ok) pushToast({ title: 'Duplicated serial record', description: res.data?.serialNumber, type: 'success' })
                      }}
                      className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-navy-900 dark:hover:bg-slate-800"
                      title="Duplicate as new serial"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {perms.archive && (
                    <button
                      type="button"
                      onClick={() => setArchiveTarget(eq)}
                      className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-amber-600 dark:hover:bg-slate-800"
                      title={eq.stockStatus === 'archived' ? 'Restore to stock' : 'Archive serial'}
                    >
                      {eq.stockStatus === 'archived' ? (
                        <RotateCcw className="h-3.5 w-3.5" />
                      ) : (
                        <Archive className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                <tr>
                  <th className="px-4 py-3">Ref ID</th>
                  <th className="px-4 py-3">Model / Device</th>
                  <th className="px-4 py-3">Manufacturer</th>
                  <th className="px-4 py-3">Serial Number</th>
                  <th className="px-4 py-3">Spec Label</th>
                  <th className="px-4 py-3">Purchase Date</th>
                  <th className="px-4 py-3 text-right">Price (INR)</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {paginated.map((eq) => (
                  <tr key={eq.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono font-semibold text-cyan-700 dark:text-cyan-400">
                      {eq.refId}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-navy-900 dark:text-white">{eq.modelCode}</div>
                      <div className="text-[11px] text-slate-500">{eq.deviceTypeLabel}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{eq.manufacturerLabel}</td>
                    <td className="px-4 py-3 font-mono text-slate-800 dark:text-slate-200">{eq.serialNumber}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {eq.capacityValue} {eq.capacityUnit}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {formatDate(eq.purchaseDate, db.settings.dateFormat)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-navy-900 dark:text-white">
                      {formatINR(eq.price)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={eq.stockStatus} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => navigate(`/equipment/${eq.id}`)}
                        className="rounded-md px-2 py-1 text-xs font-semibold text-cyan-700 hover:bg-cyan-50 dark:text-cyan-400 dark:hover:bg-cyan-950"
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

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className={btnSecondary}
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <span className="px-2 font-semibold text-navy-900 dark:text-white">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className={btnSecondary}
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Serial ${editing.refId}` : 'Register Equipment Serial Unit'}
        subtitle="Manual catalogue entry — no clinical recommendation or operating instructions."
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setFormOpen(false)} className={btnSecondary}>
              Cancel
            </button>
            <button type="button" onClick={handleSave} className={btnPrimary}>
              {editing ? 'Save Changes' : 'Register Unit'}
            </button>
          </>
        }
      >
        <div className="space-y-3.5">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {formError}
            </div>
          )}
          <div>
            <label className={labelCls}>Equipment Model *</label>
            <select
              value={modelId}
              disabled={Boolean(editing)}
              onChange={(e) => handleModelChange(e.target.value)}
              className={inputCls}
            >
              {db.models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.modelCode} — {m.deviceTypeLabel} ({m.manufacturerLabel})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Serial Number *</label>
              <input
                type="text"
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                placeholder="e.g. KMS-26-PM500-0105"
                className={`${inputCls} font-mono`}
              />
            </div>
            <div>
              <label className={labelCls}>Branch / Depot *</label>
              <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className={inputCls}>
                {db.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={labelCls}>Purchase Date</label>
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Warranty (Months)</label>
              <input
                type="number"
                min={0}
                value={warrantyMonths}
                onChange={(e) => setWarrantyMonths(Number(e.target.value))}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Unit Price (INR)</label>
              <input
                type="number"
                min={0}
                value={price}
                onChange={(e) => setPrice(Number(e.target.value))}
                className={inputCls}
              />
            </div>
          </div>
          <div>
            <label className={labelCls}>Supplier Label</label>
            <select value={supplierName} onChange={(e) => setSupplierName(e.target.value)} className={inputCls}>
              {db.settings.dictionaries.suppliers.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Administrative Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Rack location, carton label, batch reference…"
              className={inputCls}
            />
          </div>
        </div>
      </Modal>

      {/* CSV Import Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Bulk CSV Equipment Import (Preview & Validation)"
        subtitle="Paste CSV rows matching the header format. Duplicate serial numbers are flagged and skipped safely."
        size="lg"
        footer={
          <>
            <button type="button" onClick={() => setImportOpen(false)} className={btnSecondary}>
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmImport}
              disabled={importPreview.filter((r) => r.valid).length === 0}
              className={btnCyan}
            >
              Import {importPreview.filter((r) => r.valid).length} Valid Row(s)
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <textarea
            rows={5}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            className={`${inputCls} font-mono text-[11px]`}
          />
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-[11px]">
              <thead className="bg-slate-50 dark:bg-slate-950 font-semibold text-slate-500">
                <tr>
                  <th className="px-3 py-2">Row</th>
                  <th className="px-3 py-2">Model</th>
                  <th className="px-3 py-2">Serial Number</th>
                  <th className="px-3 py-2">Price</th>
                  <th className="px-3 py-2">Validation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {importPreview.map((r) => (
                  <tr key={r.rowNum}>
                    <td className="px-3 py-1.5">{r.rowNum}</td>
                    <td className="px-3 py-1.5 font-mono">{r.modelCode}</td>
                    <td className="px-3 py-1.5 font-mono">{r.serialNumber}</td>
                    <td className="px-3 py-1.5">{formatINR(r.price)}</td>
                    <td className="px-3 py-1.5">
                      {r.valid ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Ready
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-rose-600 font-semibold">
                          <AlertCircle className="h-3.5 w-3.5" /> {r.error}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Modal>

      {/* Archive Confirmation */}
      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title={archiveTarget?.stockStatus === 'archived' ? 'Restore Serial Unit' : 'Archive Serial Unit'}
        description={
          archiveTarget?.stockStatus === 'archived'
            ? `Restore ${archiveTarget.serialNumber} back into active In Stock inventory?`
            : `Archive ${archiveTarget?.serialNumber}? Historical references remain preserved.`
        }
        confirmLabel={archiveTarget?.stockStatus === 'archived' ? 'Restore' : 'Archive'}
        variant={archiveTarget?.stockStatus === 'archived' ? 'primary' : 'danger'}
        onCancel={() => setArchiveTarget(null)}
        onConfirm={() => {
          if (!archiveTarget) return
          const res = archiveEquipment(archiveTarget.id, archiveTarget.stockStatus !== 'archived')
          if (!res.ok) {
            pushToast({ title: 'Action blocked', description: res.error, type: 'error' })
          } else {
            pushToast({
              title: archiveTarget.stockStatus === 'archived' ? 'Restored to stock' : 'Record archived',
              description: archiveTarget.serialNumber,
              type: 'success',
            })
          }
          setArchiveTarget(null)
        }}
      />
    </div>
  )
}
