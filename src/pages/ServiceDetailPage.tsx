import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Printer } from 'lucide-react'
import { useAppStore } from '@/store/useAppStore'
import { ROLES } from '@/lib/roles'
import { EmptyState, StatusBadge, btnCyan, btnPrimary, btnSecondary, inputCls, labelCls } from '@/components/ui/primitives'
import { PrintDocumentFrame } from '@/components/PrintDocumentFrame'
import { formatDate, formatINR } from '@/lib/utils'

export function ServiceDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { db, updateServiceTicket, completeServiceTicket, pushToast } = useAppStore()
  const perms = ROLES[db.activeRole].permissions.service

  const ticket = db.serviceTickets.find((t) => t.id === id)
  const [obsNote, setObsNote] = useState(ticket?.observationNote ?? '')
  const [completedDate, setCompletedDate] = useState('2026-12-26')

  if (!ticket) {
    return (
      <EmptyState
        icon={<ArrowLeft className="h-6 w-6" />}
        title="Service ticket not found"
        description="Return to the Service & AMC module."
        action={
          <button type="button" onClick={() => navigate('/service')} className={btnPrimary}>
            Back to Service &amp; AMC
          </button>
        }
      />
    )
  }

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/service')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-navy-900 dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Service &amp; AMC
        </button>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => window.print()} className={btnSecondary}>
            <Printer className="h-3.5 w-3.5" /> Print DEMO Visit Report
          </button>
        </div>
      </div>

      <PrintDocumentFrame docType="SERVICE VISIT REPORT (DEMO)" refNumber={ticket.refId}>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs mb-5">
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400">Asset &amp; Site</div>
            <div className="mt-1 font-bold text-navy-900 dark:text-white">{ticket.institutionAlias}</div>
            <div>{ticket.installedSite}</div>
            <div className="font-mono text-cyan-700 dark:text-cyan-400 mt-0.5">{ticket.serialNumber} ({ticket.assetRef})</div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400">Assignment</div>
            <div className="mt-1 font-semibold">{ticket.assignedTechnician}</div>
            <div>Visit Date: {formatDate(ticket.visitDate, db.settings.dateFormat)}</div>
            {ticket.amcRef && <div>AMC Ref: {ticket.amcRef}</div>}
          </div>
          <div className="sm:text-right space-y-1">
            <div><StatusBadge status={ticket.status} /></div>
            <div><StatusBadge status={ticket.priority} label={`Priority: ${ticket.priority}`} /></div>
            <div className="font-bold">Visit Fee: {formatINR(ticket.serviceFee)}</div>
          </div>
        </div>

        <div className="space-y-3 text-xs">
          <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100 dark:bg-slate-800/60 dark:border-slate-700">
            <div className="font-bold text-navy-900 dark:text-white mb-1">Reported Issue / Visit Purpose</div>
            <div>{ticket.issueNote}</div>
          </div>

          <div className="rounded-xl bg-cyan-50/40 p-3.5 border border-cyan-100 dark:bg-cyan-950/20 dark:border-cyan-900/50">
            <div className="font-bold text-navy-900 dark:text-white mb-1">
              Recorded Technician Observation (Non-Clinical, No Repair Instructions)
            </div>
            <div>{ticket.observationNote || 'No observation logged yet.'}</div>
          </div>
        </div>
      </PrintDocumentFrame>

      {ticket.status !== 'completed' && perms.edit && (
        <div className="no-print rounded-2xl border border-slate-200 bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-bold text-navy-900 dark:text-white">Update Observation &amp; Close Visit</h3>
          <div>
            <label className={labelCls}>Recorded Observation Note</label>
            <textarea
              rows={3}
              value={obsNote}
              onChange={(e) => setObsNote(e.target.value)}
              placeholder="Log visual observation, hour meter reading, or facility acknowledgment…"
              className={inputCls}
            />
          </div>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <label className={labelCls}>Completion Date</label>
              <input
                type="date"
                value={completedDate}
                onChange={(e) => setCompletedDate(e.target.value)}
                className={inputCls}
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  updateServiceTicket(ticket.id, { observationNote: obsNote, status: 'in_progress' })
                  pushToast({ title: 'Observation saved', description: 'Marked ticket In Progress.', type: 'info' })
                }}
                className={btnSecondary}
              >
                Save Progress
              </button>
              {perms.complete && (
                <button
                  type="button"
                  onClick={() => {
                    const res = completeServiceTicket(ticket.id, obsNote, completedDate)
                    if (res.ok) {
                      pushToast({
                        title: 'Service visit completed',
                        description: 'Updated linked asset last service date.',
                        type: 'success',
                      })
                    }
                  }}
                  className={btnCyan}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Complete Visit
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
