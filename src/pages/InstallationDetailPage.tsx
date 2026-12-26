import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Printer, CheckSquare, Square } from 'lucide-react'
import { useAppStore } from '@/store/useAppStore'
import { ROLES } from '@/lib/roles'
import { EmptyState, StatusBadge, btnCyan, btnPrimary, btnSecondary, inputCls, labelCls } from '@/components/ui/primitives'
import { Modal } from '@/components/ui/Modal'
import { PrintDocumentFrame } from '@/components/PrintDocumentFrame'
import { formatDate, formatDateTime } from '@/lib/utils'

export function InstallationDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { db, toggleChecklistItem, completeHandover, pushToast } = useAppStore()
  const perms = ROLES[db.activeRole].permissions.installations

  const inst = db.installations.find((i) => i.id === id)
  const [completeOpen, setCompleteOpen] = useState(false)
  const [handoverDate, setHandoverDate] = useState('2026-12-26')
  const [handoverNote, setHandoverNote] = useState('')

  if (!inst) {
    return (
      <EmptyState
        icon={<ArrowLeft className="h-6 w-6" />}
        title="Installation record not found"
        description="Check the URL or return to the installation calendar."
        action={
          <button type="button" onClick={() => navigate('/installations')} className={btnPrimary}>
            Back to Installations
          </button>
        }
      />
    )
  }

  const checkedCount = inst.checklist.filter((c) => c.checked).length
  const pct = Math.round((checkedCount / Math.max(1, inst.checklist.length)) * 100)

  const handleComplete = () => {
    const res = completeHandover(inst.id, handoverDate, handoverNote)
    if (!res.ok) {
      pushToast({ title: 'Could not complete handover', description: res.error, type: 'error' })
      return
    }
    pushToast({
      title: 'Handover completed',
      description: `Marked serial(s) Installed and created ${res.data?.assetsCreated ?? 0} warranty asset record(s).`,
      type: 'success',
    })
    setCompleteOpen(false)
  }

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/installations')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-navy-900 dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Installations
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => window.print()} className={btnSecondary}>
            <Printer className="h-3.5 w-3.5" /> Print DEMO Handover Note
          </button>
          {inst.status !== 'completed' && perms.complete && (
            <button type="button" onClick={() => setCompleteOpen(true)} className={btnCyan}>
              <CheckCircle2 className="h-3.5 w-3.5" /> Complete Handover
            </button>
          )}
        </div>
      </div>

      <PrintDocumentFrame docType="HANDOVER RECORD (DEMO)" refNumber={inst.refId}>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs mb-5">
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400">Institution &amp; Site</div>
            <div className="mt-1 text-sm font-bold text-navy-900 dark:text-white">{inst.institutionAlias}</div>
            <div className="text-slate-600 dark:text-slate-400">{inst.siteName}</div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400">Appointment &amp; Installer</div>
            <div className="mt-1 font-semibold">{formatDate(inst.appointmentDate, db.settings.dateFormat)} · {inst.appointmentTime}</div>
            <div className="text-slate-600 dark:text-slate-400">{inst.installerName}</div>
          </div>
          <div className="sm:text-right">
            <div className="text-[10px] font-bold uppercase text-slate-400">Status / Handover</div>
            <div className="mt-1"><StatusBadge status={inst.status} /></div>
            <div className="mt-1 text-slate-500">
              {inst.handoverDate ? `Handed over ${formatDate(inst.handoverDate, db.settings.dateFormat)}` : `Quote: ${inst.quoteRef}`}
            </div>
          </div>
        </div>

        <div className="mb-5">
          <div className="text-xs font-bold text-navy-900 dark:text-white mb-2">Allocated Serial Units</div>
          <div className="flex flex-wrap gap-2">
            {inst.serialIds.map((sid) => {
              const eq = db.equipment.find((e) => e.id === sid)
              return (
                <button
                  key={sid}
                  type="button"
                  onClick={() => navigate(`/equipment/${sid}`)}
                  className="rounded-lg border border-cyan-200 bg-cyan-50/70 px-3 py-1.5 text-left text-xs hover:bg-cyan-100 dark:border-cyan-800 dark:bg-cyan-950/40"
                >
                  <div className="font-mono font-bold text-navy-900 dark:text-cyan-300">
                    {eq?.serialNumber ?? sid}
                  </div>
                  <div className="text-[10px] text-slate-500">{eq?.modelCode} · {eq?.deviceTypeLabel}</div>
                </button>
              )
            })}
          </div>
        </div>

        <div className="mb-4">
          <div className="flex items-center justify-between mb-2">
            <div className="text-xs font-bold text-navy-900 dark:text-white">
              Manual Documentation Checklist ({checkedCount}/{inst.checklist.length})
            </div>
            <span className="text-[11px] font-bold text-cyan-700">{pct}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 mb-3">
            <div className="h-full rounded-full bg-cyan-600 transition-all" style={{ width: `${pct}%` }} />
          </div>
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:border-slate-700 dark:divide-slate-800">
            {inst.checklist.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={inst.status === 'completed'}
                onClick={() => toggleChecklistItem(inst.id, item.id)}
                className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs hover:bg-slate-50 disabled:opacity-90 dark:hover:bg-slate-800/40"
              >
                <div className="flex items-center gap-2.5">
                  {item.checked ? (
                    <CheckSquare className="h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <Square className="h-4 w-4 shrink-0 text-slate-400" />
                  )}
                  <span className={item.checked ? 'text-slate-900 font-medium dark:text-slate-100' : 'text-slate-600 dark:text-slate-300'}>
                    {item.label}
                  </span>
                </div>
                {item.checkedAt && (
                  <span className="text-[10px] text-slate-400 shrink-0">{formatDateTime(item.checkedAt)}</span>
                )}
              </button>
            ))}
          </div>
        </div>

        {inst.installationNote && (
          <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
            <strong className="text-navy-900 dark:text-white">Installation Note:</strong> {inst.installationNote}
          </div>
        )}
      </PrintDocumentFrame>

      <Modal
        open={completeOpen}
        onClose={() => setCompleteOpen(false)}
        title="Complete Asset Handover"
        subtitle="Atomically updates linked serial(s) to Installed and creates Asset & Warranty Register records."
        size="sm"
        footer={
          <>
            <button type="button" onClick={() => setCompleteOpen(false)} className={btnSecondary}>
              Cancel
            </button>
            <button type="button" onClick={handleComplete} className={btnPrimary}>
              Confirm Handover
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className={labelCls}>Handover Date *</label>
            <input type="date" value={handoverDate} onChange={(e) => setHandoverDate(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Handover Documentation Note</label>
            <textarea
              rows={3}
              value={handoverNote}
              onChange={(e) => setHandoverNote(e.target.value)}
              placeholder="e.g. Manual envelope and registry card received by facility desk."
              className={inputCls}
            />
          </div>
        </div>
      </Modal>
    </div>
  )
}
