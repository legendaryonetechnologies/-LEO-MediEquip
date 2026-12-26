import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import * as XLSX from 'xlsx'
import { Download, FileSpreadsheet, Printer, Building2 } from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts'
import { useAppStore } from '@/store/useAppStore'
import { ROLES } from '@/lib/roles'
import { Card, PageHeader, StatusBadge, btnCyan, btnSecondary } from '@/components/ui/primitives'
import { deriveAMCStatus, deriveWarrantyStatus, isInvoiceOutstanding } from '@/lib/businessRules'
import { exportToCsv, formatDate, formatINR } from '@/lib/utils'

type ReportTab = 'stock' | 'quotes' | 'warranty' | 'service' | 'financial'

export function ReportsPage() {
  const navigate = useNavigate()
  const db = useAppStore((s) => s.db)
  const pushToast = useAppStore((s) => s.pushToast)
  const canExport = ROLES[db.activeRole].permissions.reports.export

  const [tab, setTab] = useState<ReportTab>('stock')
  const [branchFilter, setBranchFilter] = useState('all')

  const matchBranch = (bid?: string) => branchFilter === 'all' || bid === branchFilter

  const reportData = useMemo(() => {
    const equipment = db.equipment.filter((e) => e.stockStatus !== 'archived' && matchBranch(e.branchId))
    const quotes = db.quotations.filter((q) => !q.archived && matchBranch(q.branchId))
    const assets = db.assets
      .filter((a) => !a.archived && matchBranch(a.branchId))
      .map((a) => ({ ...a, derivedStatus: deriveWarrantyStatus(a, db.settings.warrantyExpiryWarningDays) }))
    const amcs = db.amcContracts
      .filter((c) => !c.archived)
      .map((c) => ({ ...c, derivedStatus: deriveAMCStatus(c, 60) }))
    const tickets = db.serviceTickets.filter((t) => !t.archived)
    const invoices = db.invoices.filter((i) => !i.archived && matchBranch(i.branchId))

    return { equipment, quotes, assets, amcs, tickets, invoices }
  }, [db, branchFilter])

  const getExportRows = (): { name: string; headers: string[]; rows: Array<Array<unknown>> } => {
    switch (tab) {
      case 'stock':
        return {
          name: 'stock-inventory',
          headers: ['Ref ID', 'Model', 'Device Type', 'Serial Number', 'Status', 'Branch', 'Price (INR)'],
          rows: reportData.equipment.map((e) => [
            e.refId,
            e.modelCode,
            e.deviceTypeLabel,
            e.serialNumber,
            e.stockStatus,
            db.branches.find((b) => b.id === e.branchId)?.name ?? e.branchId,
            e.price,
          ]),
        }
      case 'quotes':
        return {
          name: 'quote-pipeline',
          headers: ['Ref ID', 'Institution', 'Site', 'Subtotal', 'Service Add-on', 'Tax', 'Total (INR)', 'Validity', 'Status'],
          rows: reportData.quotes.map((q) => [
            q.refId,
            q.institutionAlias,
            q.siteName,
            q.subtotal,
            q.serviceAddOnTotal,
            q.taxAmount,
            q.quoteTotal,
            q.validityDate,
            q.status,
          ]),
        }
      case 'warranty':
        return {
          name: 'warranty-and-amc',
          headers: ['Ref ID', 'Customer Asset ID', 'Serial', 'Institution', 'Warranty End', 'Status'],
          rows: reportData.assets.map((a) => [
            a.refId,
            a.customerAssetId,
            a.serialNumber,
            a.institutionAlias,
            a.warrantyEnd,
            a.derivedStatus,
          ]),
        }
      case 'service':
        return {
          name: 'service-performance',
          headers: ['Ticket Ref', 'Serial', 'Institution', 'Technician', 'Visit Date', 'Priority', 'Service Fee', 'Status'],
          rows: reportData.tickets.map((t) => [
            t.refId,
            t.serialNumber,
            t.institutionAlias,
            t.assignedTechnician,
            t.visitDate,
            t.priority,
            t.serviceFee,
            t.status,
          ]),
        }
      case 'financial':
        return {
          name: 'financial-ledger',
          headers: ['Invoice #', 'Institution', 'Issue Date', 'Due Date', 'Total (INR)', 'Paid (Demo)', 'Balance', 'Status'],
          rows: reportData.invoices.map((i) => [
            i.invoiceNumber,
            i.institutionAlias,
            i.issueDate,
            i.dueDate,
            i.totalAmount,
            i.paidAmount,
            i.balanceAmount,
            i.status,
          ]),
        }
    }
  }

  const handleCsv = () => {
    const { name, headers, rows } = getExportRows()
    exportToCsv(`leo-mediequip-${name}.csv`, headers, rows)
    pushToast({ title: 'CSV exported', description: `${rows.length} row(s) downloaded.`, type: 'success' })
  }

  const handleExcel = () => {
    const { name, headers, rows } = getExportRows()
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows])
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'DEMO Report')
    XLSX.writeFile(wb, `leo-mediequip-${name}.xlsx`)
    pushToast({ title: 'Excel (.xlsx) exported', description: `${rows.length} row(s) generated.`, type: 'success' })
  }

  const stockChartData = useMemo(() => {
    const map = new Map<string, number>()
    for (const e of reportData.equipment) {
      map.set(e.deviceTypeLabel, (map.get(e.deviceTypeLabel) ?? 0) + 1)
    }
    return Array.from(map.entries()).map(([name, count]) => ({ name, count }))
  }, [reportData.equipment])

  const quoteChartData = useMemo(() => {
    const stages = ['draft', 'pending_approval', 'approved', 'allocated', 'rejected']
    return stages.map((st) => ({
      stage: st.replace(/_/g, ' '),
      value: reportData.quotes.filter((q) => q.status === st).reduce((s, q) => s + q.quoteTotal, 0),
    }))
  }, [reportData.quotes])

  const financialSummary = useMemo(() => {
    const posted = reportData.invoices.filter((i) => i.status !== 'draft' && i.status !== 'voided' && i.status !== 'reversed')
    return {
      billed: posted.reduce((s, i) => s + i.totalAmount, 0),
      collected: posted.reduce((s, i) => s + i.paidAmount, 0),
      outstanding: posted.filter(isInvoiceOutstanding).reduce((s, i) => s + i.balanceAmount, 0),
      drafts: reportData.invoices.filter((i) => i.status === 'draft').reduce((s, i) => s + i.totalAmount, 0),
    }
  }, [reportData.invoices])

  return (
    <div className="space-y-4">
      <PageHeader
        title="Reports & Analytics"
        description="Reconciled operational & financial summaries computed directly from the active store selection (DEMO)."
        actions={
          <div className="no-print flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900">
              <Building2 className="h-3.5 w-3.5 text-slate-400" />
              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="bg-transparent font-semibold focus:outline-none"
              >
                <option value="all">All Branches</option>
                {db.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <button type="button" onClick={() => window.print()} className={btnSecondary}>
              <Printer className="h-3.5 w-3.5" /> Print / PDF
            </button>
            {canExport && (
              <>
                <button type="button" onClick={handleCsv} className={btnSecondary}>
                  <Download className="h-3.5 w-3.5" /> CSV
                </button>
                <button type="button" onClick={handleExcel} className={btnCyan}>
                  <FileSpreadsheet className="h-3.5 w-3.5" /> Excel (.xlsx)
                </button>
              </>
            )}
          </div>
        }
      />

      {/* Tabs */}
      <div className="no-print flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 dark:border-slate-800 dark:bg-slate-900">
        {[
          { id: 'stock', label: 'Stock & Inventory' },
          { id: 'quotes', label: 'Quote Pipeline' },
          { id: 'warranty', label: 'Warranty & AMC' },
          { id: 'service', label: 'Service Performance' },
          { id: 'financial', label: 'Financial Ledger' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as ReportTab)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === t.id ? 'bg-navy-900 text-white dark:bg-cyan-600' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'stock' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Card className="p-3.5"><div className="text-[11px] text-slate-500">Active Units</div><div className="text-xl font-bold text-navy-900 dark:text-white">{reportData.equipment.length}</div></Card>
            <Card className="p-3.5"><div className="text-[11px] text-slate-500">In Stock</div><div className="text-xl font-bold text-emerald-600">{reportData.equipment.filter((e) => e.stockStatus === 'in_stock').length}</div></Card>
            <Card className="p-3.5"><div className="text-[11px] text-slate-500">Installed</div><div className="text-xl font-bold text-cyan-700">{reportData.equipment.filter((e) => e.stockStatus === 'installed').length}</div></Card>
            <Card className="p-3.5"><div className="text-[11px] text-slate-500">Total List Value</div><div className="text-xl font-bold text-navy-900 tabular-nums dark:text-white">{formatINR(reportData.equipment.reduce((s, e) => s + e.price, 0))}</div></Card>
          </div>
          <Card className="p-4">
            <h3 className="text-sm font-bold text-navy-900 dark:text-white mb-3">Units by Device Type</h3>
            <div className="h-[230px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stockChartData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Serial Units" fill="#0891b2" radius={[6, 6, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      )}

      {tab === 'quotes' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Card className="p-3.5"><div className="text-[11px] text-slate-500">Total Quotes</div><div className="text-xl font-bold">{reportData.quotes.length}</div></Card>
            <Card className="p-3.5"><div className="text-[11px] text-slate-500">Pipeline Value</div><div className="text-xl font-bold tabular-nums">{formatINR(reportData.quotes.reduce((s, q) => s + q.quoteTotal, 0))}</div></Card>
            <Card className="p-3.5"><div className="text-[11px] text-slate-500">Allocated Value</div><div className="text-xl font-bold text-emerald-600 tabular-nums">{formatINR(reportData.quotes.filter((q) => q.status === 'allocated').reduce((s, q) => s + q.quoteTotal, 0))}</div></Card>
            <Card className="p-3.5"><div className="text-[11px] text-slate-500">Pending Approval</div><div className="text-xl font-bold text-amber-600">{reportData.quotes.filter((q) => q.status === 'pending_approval').length}</div></Card>
          </div>
          <Card className="p-4">
            <h3 className="text-sm font-bold text-navy-900 dark:text-white mb-3">Quotation Value by Stage (INR)</h3>
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={quoteChartData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="stage" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                  <Tooltip formatter={(v) => formatINR(Number(v ?? 0))} />
                  <Bar dataKey="value" name="Value" fill="#0a1f3d" radius={[6, 6, 0, 0]} maxBarSize={44} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      )}

      {tab === 'warranty' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950">
                <tr>
                  <th className="px-4 py-3">Asset Ref</th>
                  <th className="px-4 py-3">Serial</th>
                  <th className="px-4 py-3">Institution</th>
                  <th className="px-4 py-3">Warranty End</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {reportData.assets.map((a) => (
                  <tr key={a.id} onClick={() => navigate(`/assets/${a.id}`)} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono font-bold text-cyan-700">{a.refId}</td>
                    <td className="px-4 py-3 font-mono">{a.serialNumber}</td>
                    <td className="px-4 py-3">{a.institutionAlias}</td>
                    <td className="px-4 py-3">{formatDate(a.warrantyEnd, db.settings.dateFormat)}</td>
                    <td className="px-4 py-3"><StatusBadge status={a.derivedStatus} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'service' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950">
                <tr>
                  <th className="px-4 py-3">Ticket</th>
                  <th className="px-4 py-3">Serial</th>
                  <th className="px-4 py-3">Technician</th>
                  <th className="px-4 py-3">Visit Date</th>
                  <th className="px-4 py-3 text-right">Fee (INR)</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {reportData.tickets.map((t) => (
                  <tr key={t.id} onClick={() => navigate(`/service/${t.id}`)} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono font-bold text-cyan-700">{t.refId}</td>
                    <td className="px-4 py-3 font-mono">{t.serialNumber}</td>
                    <td className="px-4 py-3">{t.assignedTechnician}</td>
                    <td className="px-4 py-3">{formatDate(t.visitDate, db.settings.dateFormat)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatINR(t.serviceFee)}</td>
                    <td className="px-4 py-3"><StatusBadge status={t.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'financial' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Card className="p-3.5"><div className="text-[11px] text-slate-500">Posted Billed</div><div className="text-xl font-bold tabular-nums">{formatINR(financialSummary.billed)}</div></Card>
            <Card className="p-3.5"><div className="text-[11px] text-slate-500">Collected (Demo)</div><div className="text-xl font-bold text-emerald-600 tabular-nums">{formatINR(financialSummary.collected)}</div></Card>
            <Card className="p-3.5"><div className="text-[11px] text-slate-500">Outstanding Balance</div><div className="text-xl font-bold text-rose-600 tabular-nums">{formatINR(financialSummary.outstanding)}</div></Card>
            <Card className="p-3.5"><div className="text-[11px] text-slate-500">Draft Value (Unposted)</div><div className="text-xl font-bold text-slate-500 tabular-nums">{formatINR(financialSummary.drafts)}</div></Card>
          </div>
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950">
                  <tr>
                    <th className="px-4 py-3">Invoice #</th>
                    <th className="px-4 py-3">Institution</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3 text-right">Paid</th>
                    <th className="px-4 py-3 text-right">Balance</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {reportData.invoices.map((i) => (
                    <tr key={i.id} onClick={() => navigate(`/billing/${i.id}`)} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono font-bold text-cyan-700">{i.invoiceNumber}</td>
                      <td className="px-4 py-3">{i.institutionAlias}</td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold">{formatINR(i.totalAmount)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-emerald-600">{formatINR(i.paidAmount)}</td>
                      <td className="px-4 py-3 text-right tabular-nums font-bold">{formatINR(i.balanceAmount)}</td>
                      <td className="px-4 py-3"><StatusBadge status={i.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}
