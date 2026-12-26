import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Package,
  FileText,
  CalendarCheck2,
  ShieldAlert,
  Wrench,
  RefreshCw,
  ArrowRight,
  Plus,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Building2,
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
  PieChart,
  Pie,
} from 'recharts'
import { useAppStore } from '@/store/useAppStore'
import { Card, StatusBadge, btnCyan, btnPrimary, btnSecondary } from '@/components/ui/primitives'
import {
  deriveAMCStatus,
  deriveWarrantyStatus,
  getDaysUntil,
  isInvoiceOutstanding,
} from '@/lib/businessRules'
import { formatDate, formatDateTime, formatINR } from '@/lib/utils'

export function DashboardPage() {
  const navigate = useNavigate()
  const db = useAppStore((s) => s.db)
  const [branchFilter, setBranchFilter] = useState<string>('all')

  const matchBranch = (branchId?: string) => branchFilter === 'all' || branchId === branchFilter

  const stats = useMemo(() => {
    const eq = db.equipment.filter((e) => e.stockStatus !== 'archived' && matchBranch(e.branchId))
    const inStock = eq.filter((e) => e.stockStatus === 'in_stock').length
    const reserved = eq.filter((e) => e.stockStatus === 'reserved').length
    const installed = eq.filter((e) => e.stockStatus === 'installed').length
    const underService = eq.filter((e) => e.stockStatus === 'under_service').length

    const openQuotes = db.quotations.filter(
      (q) =>
        !q.archived &&
        matchBranch(q.branchId) &&
        (q.status === 'draft' || q.status === 'pending_approval' || q.status === 'approved'),
    )
    const pendingApprovals = openQuotes.filter((q) => q.status === 'pending_approval')

    const activeInstallations = db.installations.filter(
      (i) =>
        !i.archived &&
        matchBranch(i.branchId) &&
        (i.status === 'scheduled' || i.status === 'in_progress' || i.status === 'handover_pending'),
    )

    const warrantyWarning = db.assets.filter((a) => {
      if (a.archived || !matchBranch(a.branchId)) return false
      const st = deriveWarrantyStatus(a, db.settings.warrantyExpiryWarningDays)
      return st === 'expiring_soon' || st === 'expired'
    })

    const openVisits = db.serviceTickets.filter(
      (t) =>
        !t.archived &&
        (t.status === 'open' || t.status === 'scheduled' || t.status === 'in_progress' || t.status === 'on_hold'),
    )

    const renewalsDue = db.amcContracts.filter((c) => {
      if (c.archived) return false
      const st = deriveAMCStatus(c, 60)
      return st === 'expiring_soon' || st === 'expired'
    })

    const postedInvoices = db.invoices.filter(
      (i) => !i.archived && matchBranch(i.branchId) && i.status !== 'draft' && i.status !== 'voided' && i.status !== 'reversed',
    )
    const totalBilled = postedInvoices.reduce((s, i) => s + i.totalAmount, 0)
    const totalCollected = postedInvoices.reduce((s, i) => s + i.paidAmount, 0)
    const totalOutstanding = postedInvoices.filter(isInvoiceOutstanding).reduce((s, i) => s + i.balanceAmount, 0)
    const overdueInvoices = postedInvoices.filter(
      (i) => isInvoiceOutstanding(i) && (getDaysUntil(i.dueDate) ?? 1) < 0,
    )

    return {
      totalEq: eq.length,
      inStock,
      reserved,
      installed,
      underService,
      openQuotes,
      pendingApprovals,
      activeInstallations,
      warrantyWarning,
      openVisits,
      renewalsDue,
      totalBilled,
      totalCollected,
      totalOutstanding,
      overdueInvoices,
      stockChart: [
        { name: 'In Stock', value: inStock, color: '#059669', status: 'in_stock' },
        { name: 'Reserved', value: reserved, color: '#0891b2', status: 'reserved' },
        { name: 'Installed', value: installed, color: '#0a1f3d', status: 'installed' },
        { name: 'Service', value: underService, color: '#d97706', status: 'under_service' },
      ],
      ticketChart: [
        { name: 'Open', value: db.serviceTickets.filter((t) => !t.archived && t.status === 'open').length, color: '#0891b2' },
        { name: 'Scheduled', value: db.serviceTickets.filter((t) => !t.archived && t.status === 'scheduled').length, color: '#0a1f3d' },
        { name: 'In Progress', value: db.serviceTickets.filter((t) => !t.archived && t.status === 'in_progress').length, color: '#6366f1' },
        { name: 'On Hold', value: db.serviceTickets.filter((t) => !t.archived && t.status === 'on_hold').length, color: '#d97706' },
        { name: 'Completed', value: db.serviceTickets.filter((t) => !t.archived && t.status === 'completed').length, color: '#059669' },
      ].filter((d) => d.value > 0),
    }
  }, [db, branchFilter])

  const upcomingSchedule = useMemo(() => {
    const items: Array<{ id: string; date: string; kind: 'Installation' | 'Service' | 'AMC Renewal'; ref: string; title: string; subtitle: string; to: string }> = []
    for (const inst of db.installations) {
      if (!inst.archived && inst.status !== 'completed' && inst.status !== 'cancelled' && matchBranch(inst.branchId)) {
        items.push({
          id: `u-i-${inst.id}`,
          date: inst.appointmentDate,
          kind: 'Installation',
          ref: inst.refId,
          title: inst.institutionAlias,
          subtitle: `${inst.installerName} · ${inst.appointmentTime}`,
          to: `/installations/${inst.id}`,
        })
      }
    }
    for (const tkt of db.serviceTickets) {
      if (!tkt.archived && tkt.status !== 'completed' && tkt.status !== 'cancelled') {
        items.push({
          id: `u-t-${tkt.id}`,
          date: tkt.visitDate,
          kind: 'Service',
          ref: tkt.refId,
          title: `${tkt.serialNumber} · ${tkt.institutionAlias}`,
          subtitle: tkt.assignedTechnician,
          to: `/service/${tkt.id}`,
        })
      }
    }
    for (const amc of db.amcContracts) {
      if (!amc.archived && (deriveAMCStatus(amc, 60) === 'expiring_soon' || deriveAMCStatus(amc, 60) === 'expired')) {
        items.push({
          id: `u-a-${amc.id}`,
          date: amc.endDate,
          kind: 'AMC Renewal',
          ref: amc.refId,
          title: amc.institutionAlias,
          subtitle: `${amc.contractPlan} · ${formatINR(amc.renewalValue)}`,
          to: `/service`,
        })
      }
    }
    return items.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 7)
  }, [db, branchFilter])

  // Monthly billing summary derived from real invoices
  const billingChart = useMemo(() => {
    const months = ['2026-08', '2026-09', '2026-10', '2026-11', '2026-12']
    const labels = ['Aug 26', 'Sep 26', 'Oct 26', 'Nov 26', 'Dec 26']
    return months.map((m, idx) => {
      const billed = db.invoices
        .filter((i) => !i.archived && matchBranch(i.branchId) && i.status !== 'draft' && i.status !== 'voided' && i.status !== 'reversed' && i.issueDate.startsWith(m))
        .reduce((s, i) => s + i.totalAmount, 0)
      const collected = db.invoices
        .filter((i) => !i.archived && matchBranch(i.branchId))
        .flatMap((i) => i.payments)
        .filter((p) => p.date.startsWith(m))
        .reduce((s, p) => s + p.amount, 0)
      return { month: labels[idx], billed, collected }
    })
  }, [db.invoices, branchFilter])

  const kpis = [
    {
      label: 'Open Quotes',
      value: stats.openQuotes.length,
      sub: `${stats.pendingApprovals.length} pending approval`,
      icon: FileText,
      accent: 'text-cyan-700 bg-cyan-50 dark:bg-cyan-950/60 dark:text-cyan-300',
      to: '/quotations',
    },
    {
      label: 'Equipment Stock',
      value: `${stats.inStock}/${stats.totalEq}`,
      sub: `${stats.reserved} reserved · ${stats.installed} installed`,
      icon: Package,
      accent: 'text-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-300',
      to: '/equipment',
    },
    {
      label: 'Installations',
      value: stats.activeInstallations.length,
      sub: 'Scheduled / pending handover',
      icon: CalendarCheck2,
      accent: 'text-navy-800 bg-navy-50 dark:bg-navy-800 dark:text-cyan-200',
      to: '/installations',
    },
    {
      label: 'Warranty Expiries',
      value: stats.warrantyWarning.length,
      sub: `Within ${db.settings.warrantyExpiryWarningDays}d or expired`,
      icon: ShieldAlert,
      accent: 'text-amber-700 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-300',
      to: '/assets',
    },
    {
      label: 'Open Service Visits',
      value: stats.openVisits.length,
      sub: 'Logged technician queue',
      icon: Wrench,
      accent: 'text-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 dark:text-indigo-300',
      to: '/service',
    },
    {
      label: 'AMC Renewals',
      value: stats.renewalsDue.length,
      sub: 'Expiring ≤ 60d or lapsed',
      icon: RefreshCw,
      accent: 'text-rose-700 bg-rose-50 dark:bg-rose-950/60 dark:text-rose-300',
      to: '/service',
    },
  ]

  return (
    <div className="space-y-5">
      {/* Header & Filter Bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-navy-900 dark:text-white">
            Operations Overview
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Live serial registry, handover schedule, warranty alerts &amp; billing snapshot from persisted demo data.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900">
            <Building2 className="h-3.5 w-3.5 text-slate-400" />
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              aria-label="Filter dashboard by branch"
              className="bg-transparent font-semibold text-slate-700 focus:outline-none dark:text-slate-200"
            >
              <option value="all">All TN Branches</option>
              {db.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <button type="button" onClick={() => navigate('/equipment')} className={btnSecondary}>
            <Plus className="h-3.5 w-3.5" /> Register Serial
          </button>
          <button type="button" onClick={() => navigate('/quotations')} className={btnCyan}>
            <FileText className="h-3.5 w-3.5" /> New Quote
          </button>
          <button type="button" onClick={() => navigate('/reports')} className={btnPrimary}>
            Reports
          </button>
        </div>
      </div>

      {/* End-to-End Workflow Strip */}
      <Card className="bg-gradient-to-r from-navy-950 via-navy-900 to-navy-800 border-navy-800 text-white p-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">
              Primary Supply Lifecycle
            </div>
            <div className="mt-0.5 text-xs text-slate-200">
              Track every serial unit from catalogue intake through handover, warranty, AMC &amp; ledger billing.
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
            {[
              { label: '1. Serial Registry', to: '/equipment' },
              { label: '2. Quotation', to: '/quotations' },
              { label: '3. Handover', to: '/installations' },
              { label: '4. Warranty', to: '/assets' },
              { label: '5. AMC & Billing', to: '/billing' },
            ].map((step, i, arr) => (
              <div key={step.label} className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => navigate(step.to)}
                  className="rounded-lg bg-white/10 px-2.5 py-1.5 hover:bg-cyan-500/30 hover:text-cyan-200 transition"
                >
                  {step.label}
                </button>
                {i < arr.length - 1 && <ArrowRight className="h-3.5 w-3.5 text-cyan-400/70" />}
              </div>
            ))}
          </div>
        </div>
      </Card>

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {kpis.map((k) => {
          const Icon = k.icon
          return (
            <button
              key={k.label}
              type="button"
              onClick={() => navigate(k.to)}
              className="group asset-card-accent rounded-2xl border border-slate-200/90 bg-white p-4 text-left shadow-xs transition hover:border-cyan-400 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-cyan-600"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {k.label}
                </span>
                <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${k.accent}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2 font-display text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
                {k.value}
              </div>
              <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span className="truncate">{k.sub}</span>
                <ArrowRight className="h-3 w-3 shrink-0 opacity-0 group-hover:opacity-100 text-cyan-600 transition" />
              </div>
            </button>
          )
        })}
      </div>

      {/* Main Working Grid: Upcoming Schedule + Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Operational Schedule Queue */}
        <Card className="p-4 xl:col-span-1 flex flex-col">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-navy-900 dark:text-white">
                Upcoming Operational Queue
              </h2>
              <p className="text-[11px] text-slate-500">Installations, service visits &amp; AMC renewals</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/service')}
              className="text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-400"
            >
              Calendar
            </button>
          </div>
          <div className="flex-1 divide-y divide-slate-100 dark:divide-slate-800">
            {upcomingSchedule.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">No upcoming scheduled events.</div>
            ) : (
              upcomingSchedule.map((item) => {
                const days = getDaysUntil(item.date)
                const isLate = days !== null && days < 0
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.to)}
                    className="flex w-full items-start justify-between gap-3 py-2.5 text-left hover:bg-slate-50/80 rounded-lg px-1.5 -mx-1.5 dark:hover:bg-slate-800/50"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            item.kind === 'Installation'
                              ? 'bg-navy-50 text-navy-800 dark:bg-navy-800 dark:text-cyan-200'
                              : item.kind === 'Service'
                              ? 'bg-cyan-50 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300'
                              : 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          }`}
                        >
                          {item.kind}
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          {item.ref}
                        </span>
                      </div>
                      <div className="mt-1 truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">{item.subtitle}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                        {formatDate(item.date)}
                      </div>
                      <div
                        className={`text-[10px] font-semibold ${
                          isLate ? 'text-rose-600' : days !== null && days <= 7 ? 'text-amber-600' : 'text-slate-400'
                        }`}
                      >
                        {days === null ? '' : isLate ? `${Math.abs(days)}d overdue` : days === 0 ? 'Today' : `In ${days}d`}
                      </div>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </Card>

        {/* Financial Snapshot & Chart */}
        <Card className="p-4 xl:col-span-2 flex flex-col">
          <div className="mb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-navy-900 dark:text-white">
                Billing vs Demo Collections (INR)
              </h2>
              <p className="text-[11px] text-slate-500">
                Posted customer invoices reconciled with local demo payment entries
              </p>
            </div>
            <div className="flex flex-wrap gap-3 text-xs">
              <div>
                <span className="text-slate-500">Billed: </span>
                <span className="font-bold text-navy-900 dark:text-white tabular-nums">{formatINR(stats.totalBilled)}</span>
              </div>
              <div>
                <span className="text-slate-500">Collected: </span>
                <span className="font-bold text-emerald-600 tabular-nums">{formatINR(stats.totalCollected)}</span>
              </div>
              <div>
                <span className="text-slate-500">Outstanding: </span>
                <span className="font-bold text-rose-600 tabular-nums">{formatINR(stats.totalOutstanding)}</span>
              </div>
            </div>
          </div>
          <div className="h-[245px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={billingChart} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  formatter={(value) => formatINR(Number(value ?? 0))}
                  contentStyle={{ borderRadius: 12, borderColor: '#cbd5e1', fontSize: 12 }}
                />
                <Bar dataKey="billed" name="Posted Billed" fill="#0a1f3d" radius={[6, 6, 0, 0]} maxBarSize={36} />
                <Bar dataKey="collected" name="Collected (Demo)" fill="#0891b2" radius={[6, 6, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Bottom Row: Stock Breakdown, Service Status, Pending Exceptions & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-bold text-navy-900 dark:text-white">Equipment Stock by Status</h2>
            <span className="text-[11px] text-slate-400">Click bar to filter</span>
          </div>
          <div className="h-[200px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.stockChart} layout="vertical" margin={{ left: 6, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} width={68} />
                <Tooltip contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                <Bar
                  dataKey="value"
                  name="Serial Units"
                  radius={[0, 6, 6, 0]}
                  barSize={22}
                  cursor="pointer"
                  onClick={(data) => {
                    const status = (data?.payload as { status?: string } | undefined)?.status
                    if (status) {
                      navigate(`/equipment?status=${status}`)
                    }
                  }}
                >
                  {stats.stockChart.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-bold text-navy-900 dark:text-white">Service Ticket Breakdown</h2>
            <button type="button" onClick={() => navigate('/service')} className="text-xs font-semibold text-cyan-700 hover:underline">
              Open queue
            </button>
          </div>
          <div className="flex items-center gap-4 h-[200px]">
            <div className="w-1/2 h-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={stats.ticketChart}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={42}
                    outerRadius={68}
                    paddingAngle={3}
                  >
                    {stats.ticketChart.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="w-1/2 space-y-2 text-xs">
              {stats.ticketChart.map((t) => (
                <div key={t.name} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: t.color }} />
                    <span className="text-slate-600 dark:text-slate-300">{t.name}</span>
                  </div>
                  <span className="font-bold tabular-nums text-navy-900 dark:text-white">{t.value}</span>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card className="p-4 flex flex-col">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-navy-900 dark:text-white">Pending Approvals &amp; Exceptions</h2>
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
              {stats.pendingApprovals.length + stats.overdueInvoices.length}
            </span>
          </div>
          <div className="space-y-2 flex-1">
            {stats.pendingApprovals.map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => navigate(`/quotations/${q.id}`)}
                className="flex w-full items-center justify-between rounded-xl border border-amber-200/80 bg-amber-50/50 px-3 py-2 text-left hover:bg-amber-50 dark:border-amber-900/50 dark:bg-amber-950/20"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Clock className="h-4 w-4 shrink-0 text-amber-600" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {q.refId} · {q.institutionAlias}
                    </div>
                    <div className="text-[10px] text-slate-500">Approval needed · {formatINR(q.quoteTotal)}</div>
                  </div>
                </div>
                <StatusBadge status="pending_approval" label="Review" />
              </button>
            ))}
            {stats.overdueInvoices.map((inv) => (
              <button
                key={inv.id}
                type="button"
                onClick={() => navigate(`/billing/${inv.id}`)}
                className="flex w-full items-center justify-between rounded-xl border border-rose-200/80 bg-rose-50/50 px-3 py-2 text-left hover:bg-rose-50 dark:border-rose-900/50 dark:bg-rose-950/20"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {inv.invoiceNumber} · {inv.institutionAlias}
                    </div>
                    <div className="text-[10px] text-slate-500">Due {formatDate(inv.dueDate)} · {formatINR(inv.balanceAmount)}</div>
                  </div>
                </div>
                <StatusBadge status="overdue" />
              </button>
            ))}
            {stats.pendingApprovals.length === 0 && stats.overdueInvoices.length === 0 && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-4 text-xs text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                No pending approvals or overdue invoices.
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Recent Activity Timeline */}
      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-navy-900 dark:text-white">Recent Operational Activity</h2>
            <p className="text-[11px] text-slate-500">Audit trail across equipment, quotes, handovers, service &amp; billing</p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/settings')}
            className="text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-400"
          >
            View full log
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {db.activityLog.slice(0, 8).map((act) => (
            <div
              key={act.id}
              className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40"
            >
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <span className="font-bold uppercase tracking-wide text-cyan-700 dark:text-cyan-400">
                  {act.module}
                </span>
                <span className="text-slate-400">{formatDateTime(act.timestamp)}</span>
              </div>
              <div className="mt-1 text-xs font-semibold text-navy-900 dark:text-white">
                {act.action} · <span className="font-mono text-slate-600 dark:text-slate-300">{act.entityRef}</span>
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                {act.details}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
