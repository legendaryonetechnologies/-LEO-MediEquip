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
import { CalendarDays, List, Plus, ChevronLeft, ChevronRight, CalendarCheck2, Download } from 'lucide-react'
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
import { exportToCsv, formatDate } from '@/lib/utils'

export function InstallationsPage() {
  const navigate = useNavigate()
  const { db, scheduleInstallation, pushToast } = useAppStore()
  const perms = ROLES[db.activeRole].permissions.installations

  const [viewMode, setViewMode] = useState<'calendar' | 'table'>('calendar')
  const [currentMonth, setCurrentMonth] = useState(new Date(2026, 11, 1)) // Dec 2026
  const [statusFilter, setStatusFilter] = useState('all')

  const [modalOpen, setModalOpen] = useState(false)
  const allocatedQuotes = db.quotations.filter((q) => !q.archived && q.status === 'allocated')
  const [quoteId, setQuoteId] = useState(allocatedQuotes[0]?.id ?? '')
  const [appointmentDate, setAppointmentDate] = useState('2026-12-30')
  const [appointmentTime, setAppointmentTime] = useState('10:00')
  const [installerName, setInstallerName] = useState(db.settings.dictionaries.installers[0] ?? '')
  const [note, setNote] = useState('')

  const filtered = useMemo(() => {
    return db.installations
      .filter((i) => !i.archived && (statusFilter === 'all' || i.status === statusFilter))
      .sort((a, b) => a.appointmentDate.localeCompare(b.appointmentDate))
  }, [db.installations, statusFilter])

  // Calendar grid dates
  const calendarDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(currentMonth))
    const end = endOfWeek(endOfMonth(currentMonth))
    const days: Date[] = []
    let day = start
    while (day <= end) {
      days.push(day)
      day = addDays(day, 1)
    }
    return days
  }, [currentMonth])

  const handleSchedule = () => {
    const q = db.quotations.find((x) => x.id === quoteId)
    if (!q) {
      pushToast({ title: 'Select an allocated quotation', type: 'error' })
      return
    }
    const serialIds = q.lineItems.flatMap((l) => l.allocatedSerialIds)
    const res = scheduleInstallation({
      quoteId: q.id,
      serialIds,
      appointmentDate,
      appointmentTime,
      installerName,
      installationNote: note,
    })
    if (!res.ok) {
      pushToast({ title: 'Scheduling failed', description: res.error, type: 'error' })
      return
    }
    pushToast({ title: 'Installation scheduled', description: res.data?.refId, type: 'success' })
    setModalOpen(false)
    if (res.data) navigate(`/installations/${res.data.id}`)
  }

  const handleExport = () => {
    exportToCsv(
      'leo-mediequip-installations.csv',
      ['Ref ID', 'Quote Ref', 'Institution', 'Site', 'Appointment Date', 'Time', 'Installer', 'Checklist Done', 'Handover Date', 'Status'],
      filtered.map((i) => [
        i.refId,
        i.quoteRef,
        i.institutionAlias,
        i.siteName,
        i.appointmentDate,
        i.appointmentTime,
        i.installerName,
        `${i.checklist.filter((c) => c.checked).length}/${i.checklist.length}`,
        i.handoverDate ?? '',
        i.status,
      ]),
    )
    pushToast({ title: 'Installations exported', type: 'info' })
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Installations & Handover"
        description="Appointment calendar, manual record checklist & asset handover. No technical installation instructions or compliance certifications."
        actions={
          <>
            <button type="button" onClick={handleExport} className={btnSecondary}>
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
            {perms.create && (
              <button
                type="button"
                onClick={() => {
                  setQuoteId(allocatedQuotes[0]?.id ?? '')
                  setModalOpen(true)
                }}
                className={btnPrimary}
              >
                <Plus className="h-3.5 w-3.5" /> Schedule Handover
              </button>
            )}
          </>
        }
      />

      <Card className="p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {viewMode === 'calendar' && (
            <>
              <button
                type="button"
                onClick={() => setCurrentMonth((m) => subMonths(m, 1))}
                className={btnSecondary}
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-[140px] text-center text-sm font-bold text-navy-900 dark:text-white">
                {format(currentMonth, 'MMMM yyyy')}
              </span>
              <button
                type="button"
                onClick={() => setCurrentMonth((m) => addMonths(m, 1))}
                className={btnSecondary}
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="all">All Statuses</option>
            <option value="scheduled">Scheduled</option>
            <option value="in_progress">In Progress</option>
            <option value="handover_pending">Handover Pending</option>
            <option value="completed">Completed</option>
          </select>
          <div className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-950">
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`rounded-md p-1.5 ${viewMode === 'calendar' ? 'bg-white text-navy-900 shadow-2xs dark:bg-slate-800 dark:text-cyan-300' : 'text-slate-500'}`}
              title="Calendar view"
            >
              <CalendarDays className="h-4 w-4" />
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
      </Card>

      {viewMode === 'calendar' ? (
        <Card className="overflow-hidden">
          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="py-2">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800">
            {calendarDays.map((day) => {
              const iso = format(day, 'yyyy-MM-dd')
              const inMonth = isSameMonth(day, currentMonth)
              const isToday = isSameDay(day, new Date(2026, 11, 26))
              const dayEvents = filtered.filter((i) => i.appointmentDate === iso)
              return (
                <div
                  key={iso}
                  className={`min-h-[96px] p-1.5 ${inMonth ? 'bg-white dark:bg-slate-900' : 'bg-slate-50/70 dark:bg-slate-950/40'}`}
                >
                  <div className="flex justify-between items-center mb-1">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold ${
                        isToday
                          ? 'bg-cyan-600 text-white'
                          : inMonth
                          ? 'text-slate-700 dark:text-slate-200'
                          : 'text-slate-400'
                      }`}
                    >
                      {format(day, 'd')}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {dayEvents.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => navigate(`/installations/${ev.id}`)}
                        className={`w-full truncate rounded-md px-1.5 py-1 text-left text-[10px] font-semibold transition ${
                          ev.status === 'completed'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                            : ev.status === 'handover_pending'
                            ? 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                            : 'bg-cyan-50 text-navy-900 border border-cyan-200 hover:bg-cyan-100 dark:bg-cyan-950 dark:text-cyan-200 dark:border-cyan-800'
                        }`}
                      >
                        {ev.refId} · {ev.institutionAlias.split(' ')[0]}
                      </button>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </Card>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<CalendarCheck2 className="h-6 w-6" />}
          title="No installations found"
          description="Schedule a handover appointment from any allocated quotation."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                <tr>
                  <th className="px-4 py-3">Ref ID</th>
                  <th className="px-4 py-3">Order / Quote</th>
                  <th className="px-4 py-3">Institution / Site</th>
                  <th className="px-4 py-3">Appointment</th>
                  <th className="px-4 py-3">Installer</th>
                  <th className="px-4 py-3">Checklist</th>
                  <th className="px-4 py-3">Handover Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((i) => {
                  const done = i.checklist.filter((c) => c.checked).length
                  return (
                    <tr key={i.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono font-bold text-cyan-700 dark:text-cyan-400">{i.refId}</td>
                      <td className="px-4 py-3 font-mono">{i.quoteRef}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-navy-900 dark:text-white">{i.institutionAlias}</div>
                        <div className="text-[11px] text-slate-500">{i.siteName}</div>
                      </td>
                      <td className="px-4 py-3">
                        {formatDate(i.appointmentDate, db.settings.dateFormat)} · {i.appointmentTime}
                      </td>
                      <td className="px-4 py-3">{i.installerName}</td>
                      <td className="px-4 py-3">
                        <span className="font-semibold tabular-nums">
                          {done}/{i.checklist.length}
                        </span>
                      </td>
                      <td className="px-4 py-3">{i.handoverDate ? formatDate(i.handoverDate, db.settings.dateFormat) : '—'}</td>
                      <td className="px-4 py-3"><StatusBadge status={i.status} /></td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => navigate(`/installations/${i.id}`)}
                          className="font-semibold text-cyan-700 hover:underline dark:text-cyan-400"
                        >
                          Open
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Schedule Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Schedule Installation & Handover"
        subtitle="Select an allocated quotation to book a documented delivery appointment."
        size="sm"
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondary}>
              Cancel
            </button>
            <button type="button" onClick={handleSchedule} disabled={!quoteId} className={btnPrimary}>
              Book Appointment
            </button>
          </>
        }
      >
        <div className="space-y-3">
          {allocatedQuotes.length === 0 ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              No allocated quotations available. Approve a quote and reserve serial stock first.
            </div>
          ) : (
            <>
              <div>
                <label className={labelCls}>Allocated Quotation *</label>
                <select value={quoteId} onChange={(e) => setQuoteId(e.target.value)} className={inputCls}>
                  {allocatedQuotes.map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.refId} — {q.institutionAlias}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Appointment Date</label>
                  <input type="date" value={appointmentDate} onChange={(e) => setAppointmentDate(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>Time Slot</label>
                  <input type="time" value={appointmentTime} onChange={(e) => setAppointmentTime(e.target.value)} className={inputCls} />
                </div>
              </div>
              <div>
                <label className={labelCls}>Assigned Installer</label>
                <select value={installerName} onChange={(e) => setInstallerName(e.target.value)} className={inputCls}>
                  {db.settings.dictionaries.installers.map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Installation Note</label>
                <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} placeholder="Entry gate, contact desk…" />
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  )
}
