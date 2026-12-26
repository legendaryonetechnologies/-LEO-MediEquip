import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  addDays,
  addMonths,
  subMonths,
  isSameMonth,
  isSameDay,
} from 'date-fns'
import { CalendarDays, Wrench, ShieldCheck, Plus, ChevronLeft, ChevronRight, RefreshCw, Download } from 'lucide-react'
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
import { deriveAMCStatus } from '@/lib/businessRules'
import { exportToCsv, formatDate, formatINR } from '@/lib/utils'
import type { TicketPriority } from '@/types/domain'

export function ServicePage() {
  const navigate = useNavigate()
  const { db, addServiceTicket, addAMCContract, renewAMCContract, pushToast } = useAppStore()
  const perms = ROLES[db.activeRole].permissions.service

  const [tab, setTab] = useState<'calendar' | 'tickets' | 'amc'>('calendar')
  const [currentMonth, setCurrentMonth] = useState(new Date(2026, 11, 1))
  const [statusFilter, setStatusFilter] = useState('all')

  // Ticket modal
  const [ticketOpen, setTicketOpen] = useState(false)
  const [tAssetId, setTAssetId] = useState(db.assets[0]?.id ?? '')
  const [tTech, setTTech] = useState(db.settings.dictionaries.technicians[0] ?? '')
  const [tVisitDate, setTVisitDate] = useState('2026-12-30')
  const [tPriority, setTPriority] = useState<TicketPriority>('medium')
  const [tIssue, setTIssue] = useState('')
  const [tFee, setTFee] = useState(0)

  // AMC modal
  const [amcOpen, setAmcOpen] = useState(false)
  const [aAssetId, setAAssetId] = useState(db.assets[0]?.id ?? '')
  const [aPlan, setAPlan] = useState(db.settings.dictionaries.contractPlans[0] ?? '')
  const [aStart, setAStart] = useState('2027-01-01')
  const [aEnd, setAEnd] = useState('2027-12-31')
  const [aValue, setAValue] = useState(14000)
  const [aNote, setANote] = useState('Scheduled checkup visits & recorded observation log only.')

  const calendarDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(currentMonth))
    const end = endOfWeek(endOfMonth(currentMonth))
    const days: Date[] = []
    let d = start
    while (d <= end) {
      days.push(d)
      d = addDays(d, 1)
    }
    return days
  }, [currentMonth])

  const tickets = useMemo(
    () =>
      db.serviceTickets
        .filter((t) => !t.archived && (statusFilter === 'all' || t.status === statusFilter))
        .sort((a, b) => a.visitDate.localeCompare(b.visitDate)),
    [db.serviceTickets, statusFilter],
  )

  const contracts = useMemo(
    () =>
      db.amcContracts
        .filter((c) => !c.archived)
        .map((c) => ({ ...c, derivedStatus: deriveAMCStatus(c, 60) })),
    [db.amcContracts],
  )

  const handleCreateTicket = () => {
    if (!tIssue.trim()) {
      pushToast({ title: 'Issue note required', type: 'error' })
      return
    }
    const linkedAmc = db.amcContracts.find((c) => c.assetId === tAssetId && c.status === 'active')
    const res = addServiceTicket({
      assetId: tAssetId,
      amcContractId: linkedAmc?.id,
      assignedTechnician: tTech,
      visitDate: tVisitDate,
      priority: tPriority,
      issueNote: tIssue,
      serviceFee: tFee,
    })
    if (!res.ok) {
      pushToast({ title: 'Could not create ticket', description: res.error, type: 'error' })
      return
    }
    pushToast({ title: 'Service ticket created', description: res.data?.refId, type: 'success' })
    setTicketOpen(false)
    setTIssue('')
    if (res.data) navigate(`/service/${res.data.id}`)
  }

  const handleCreateAMC = () => {
    const res = addAMCContract({
      assetId: aAssetId,
      contractPlan: aPlan,
      coverageNote: aNote,
      startDate: aStart,
      endDate: aEnd,
      renewalValue: aValue,
    })
    if (!res.ok) {
      pushToast({ title: 'Cannot create AMC', description: res.error, type: 'error' })
      return
    }
    pushToast({ title: 'AMC contract registered', description: res.data?.refId, type: 'success' })
    setAmcOpen(false)
  }

  const handleExport = () => {
    exportToCsv(
      'leo-mediequip-service-tickets.csv',
      ['Ticket Ref', 'Asset Ref', 'Serial', 'Institution', 'Technician', 'Visit Date', 'Priority', 'Service Fee', 'Status'],
      tickets.map((t) => [t.refId, t.assetRef, t.serialNumber, t.institutionAlias, t.assignedTechnician, t.visitDate, t.priority, t.serviceFee, t.status]),
    )
    pushToast({ title: 'Service tickets exported', type: 'info' })
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Service & AMC"
        description="Service contract calendar, technician visits & recorded observations only. No repair instructions for medical devices."
        actions={
          <>
            <button type="button" onClick={handleExport} className={btnSecondary}>
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
            {perms.create && (
              <>
                <button type="button" onClick={() => setAmcOpen(true)} className={btnSecondary}>
                  <ShieldCheck className="h-3.5 w-3.5" /> New AMC Plan
                </button>
                <button type="button" onClick={() => setTicketOpen(true)} className={btnPrimary}>
                  <Plus className="h-3.5 w-3.5" /> Log Service Ticket
                </button>
              </>
            )}
          </>
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          {[
            { id: 'calendar', label: 'Contract Calendar', icon: CalendarDays },
            { id: 'tickets', label: `Tickets (${tickets.length})`, icon: Wrench },
            { id: 'amc', label: `AMC Plans (${contracts.length})`, icon: ShieldCheck },
          ].map((t) => {
            const Icon = t.icon
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  tab === t.id ? 'bg-navy-900 text-white dark:bg-cyan-600' : 'text-slate-600 hover:text-navy-900 dark:text-slate-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {t.label}
              </button>
            )
          })}
        </div>

        {tab === 'calendar' && (
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setCurrentMonth((m) => subMonths(m, 1))} className={btnSecondary}>
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[130px] text-center text-sm font-bold text-navy-900 dark:text-white">
              {format(currentMonth, 'MMMM yyyy')}
            </span>
            <button type="button" onClick={() => setCurrentMonth((m) => addMonths(m, 1))} className={btnSecondary}>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {tab === 'tickets' && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="all">All Statuses</option>
            <option value="open">Open</option>
            <option value="scheduled">Scheduled</option>
            <option value="in_progress">In Progress</option>
            <option value="on_hold">On Hold</option>
            <option value="completed">Completed</option>
          </select>
        )}
      </div>

      {tab === 'calendar' && (
        <Card className="overflow-hidden">
          <div className="flex items-center gap-4 border-b border-slate-200 bg-slate-50 px-4 py-2 text-[11px] dark:border-slate-800 dark:bg-slate-950">
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-cyan-500" /> Service Visit</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-amber-500" /> AMC Renewal Due</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Completed Visit</span>
          </div>
          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="py-2">{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800">
            {calendarDays.map((day) => {
              const iso = format(day, 'yyyy-MM-dd')
              const inMonth = isSameMonth(day, currentMonth)
              const isToday = isSameDay(day, new Date(2026, 11, 26))
              const visitEvents = db.serviceTickets.filter((t) => !t.archived && t.visitDate === iso)
              const amcEvents = db.amcContracts.filter((c) => !c.archived && c.endDate === iso)
              return (
                <div
                  key={iso}
                  className={`min-h-[96px] p-1.5 ${inMonth ? 'bg-white dark:bg-slate-900' : 'bg-slate-50/70 dark:bg-slate-950/40'}`}
                >
                  <div className="mb-1">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold ${
                        isToday ? 'bg-navy-900 text-cyan-300 dark:bg-cyan-500 dark:text-navy-950' : inMonth ? 'text-slate-700 dark:text-slate-200' : 'text-slate-400'
                      }`}
                    >
                      {format(day, 'd')}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {visitEvents.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => navigate(`/service/${t.id}`)}
                        className={`w-full truncate rounded-md px-1.5 py-0.5 text-left text-[10px] font-semibold ${
                          t.status === 'completed'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-cyan-50 text-cyan-900 border border-cyan-200 dark:bg-cyan-950 dark:text-cyan-200 dark:border-cyan-800'
                        }`}
                      >
                        {t.refId} · {t.assignedTechnician.split(' ')[0]}
                      </button>
                    ))}
                    {amcEvents.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setTab('amc')}
                        className="w-full truncate rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-left text-[10px] font-semibold text-amber-800"
                      >
                        AMC Due: {c.refId}
                      </button>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </Card>
      )}

      {tab === 'tickets' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                <tr>
                  <th className="px-4 py-3">Ticket</th>
                  <th className="px-4 py-3">Asset / Serial</th>
                  <th className="px-4 py-3">Institution</th>
                  <th className="px-4 py-3">Technician</th>
                  <th className="px-4 py-3">Visit Date</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {tickets.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono font-bold text-cyan-700 dark:text-cyan-400">{t.refId}</td>
                    <td className="px-4 py-3">
                      <div className="font-mono font-semibold">{t.serialNumber}</div>
                      <div className="text-[11px] text-slate-500">{t.assetRef}{t.amcRef ? ` · ${t.amcRef}` : ''}</div>
                    </td>
                    <td className="px-4 py-3">{t.institutionAlias}</td>
                    <td className="px-4 py-3">{t.assignedTechnician}</td>
                    <td className="px-4 py-3">{formatDate(t.visitDate, db.settings.dateFormat)}</td>
                    <td className="px-4 py-3"><StatusBadge status={t.priority} /></td>
                    <td className="px-4 py-3"><StatusBadge status={t.status} /></td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => navigate(`/service/${t.id}`)}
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

      {tab === 'amc' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {contracts.map((c) => (
            <Card key={c.id} className="asset-card-accent p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-[10px] font-bold text-cyan-700 dark:text-cyan-400">
                    {c.refId} · Asset {c.assetRef}
                  </div>
                  <h3 className="text-sm font-bold text-navy-900 dark:text-white">{c.contractPlan}</h3>
                  <div className="text-xs text-slate-500">{c.institutionAlias} · <span className="font-mono">{c.serialNumber}</span></div>
                </div>
                <StatusBadge status={c.derivedStatus} />
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">{c.coverageNote}</p>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs dark:border-slate-800">
                <div>
                  <span className="text-slate-400">Term: </span>
                  <span className="font-semibold">{formatDate(c.startDate)} → {formatDate(c.endDate)}</span>
                </div>
                <div className="font-bold text-navy-900 tabular-nums dark:text-white">
                  {formatINR(c.renewalValue)}
                </div>
              </div>
              {(c.derivedStatus === 'expiring_soon' || c.derivedStatus === 'expired') && perms.create && (
                <button
                  type="button"
                  onClick={() => {
                    const res = renewAMCContract(c.id, '2027-02-01', '2028-01-31', c.renewalValue)
                    if (res.ok) pushToast({ title: 'AMC renewed', description: `Created ${res.data?.refId}`, type: 'success' })
                  }}
                  className={btnCyan}
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Renew for 12 Months
                </button>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* Create Ticket Modal */}
      <Modal
        open={ticketOpen}
        onClose={() => setTicketOpen(false)}
        title="Log Service Visit Ticket"
        subtitle="Administrative scheduling & recorded observation log only — no device repair instructions."
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setTicketOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="button" onClick={handleCreateTicket} className={btnPrimary}>Create Ticket</button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className={labelCls}>Registered Asset *</label>
            <select value={tAssetId} onChange={(e) => setTAssetId(e.target.value)} className={inputCls}>
              {db.assets.filter((a) => !a.archived).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.refId} — {a.serialNumber} ({a.institutionAlias})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={labelCls}>Assigned Technician</label>
              <select value={tTech} onChange={(e) => setTTech(e.target.value)} className={inputCls}>
                {db.settings.dictionaries.technicians.map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Visit Date</label>
              <input type="date" value={tVisitDate} onChange={(e) => setTVisitDate(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Priority</label>
              <select value={tPriority} onChange={(e) => setTPriority(e.target.value as TicketPriority)} className={inputCls}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>
          <div>
            <label className={labelCls}>Issue / Request Note *</label>
            <textarea rows={2} value={tIssue} onChange={(e) => setTIssue(e.target.value)} placeholder="Staff-reported note or preventive visit purpose…" className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Estimated Visit Fee (INR)</label>
            <input type="number" min={0} value={tFee} onChange={(e) => setTFee(Number(e.target.value))} className={inputCls} />
          </div>
        </div>
      </Modal>

      {/* Create AMC Modal */}
      <Modal
        open={amcOpen}
        onClose={() => setAmcOpen(false)}
        title="Register AMC Contract Plan"
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setAmcOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="button" onClick={handleCreateAMC} className={btnPrimary}>Save Contract</button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className={labelCls}>Asset *</label>
            <select value={aAssetId} onChange={(e) => setAAssetId(e.target.value)} className={inputCls}>
              {db.assets.filter((a) => !a.archived).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.refId} — {a.serialNumber} ({a.institutionAlias})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Contract Plan</label>
            <select value={aPlan} onChange={(e) => setAPlan(e.target.value)} className={inputCls}>
              {db.settings.dictionaries.contractPlans.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div><label className={labelCls}>Start Date</label><input type="date" value={aStart} onChange={(e) => setAStart(e.target.value)} className={inputCls} /></div>
            <div><label className={labelCls}>End Date</label><input type="date" value={aEnd} onChange={(e) => setAEnd(e.target.value)} className={inputCls} /></div>
            <div><label className={labelCls}>Value (INR)</label><input type="number" min={0} value={aValue} onChange={(e) => setAValue(Number(e.target.value))} className={inputCls} /></div>
          </div>
          <div>
            <label className={labelCls}>Coverage Note</label>
            <textarea rows={2} value={aNote} onChange={(e) => setANote(e.target.value)} className={inputCls} />
          </div>
        </div>
      </Modal>
    </div>
  )
}
