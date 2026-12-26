import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, Wrench, ShieldCheck, Calendar } from 'lucide-react'
import { useAppStore } from '@/store/useAppStore'
import { Card, EmptyState, PageHeader, StatusBadge, btnCyan, btnPrimary, btnSecondary } from '@/components/ui/primitives'
import { deriveWarrantyStatus, getDaysUntil, getNextServiceReminderDate, getWarrantyProgress } from '@/lib/businessRules'
import { formatDate, formatINR } from '@/lib/utils'

export function AssetDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const db = useAppStore((s) => s.db)

  const asset = db.assets.find((a) => a.id === id)
  if (!asset) {
    return (
      <EmptyState
        icon={<ArrowLeft className="h-6 w-6" />}
        title="Asset record not found"
        description="Return to the Asset & Warranty Register."
        action={
          <button type="button" onClick={() => navigate('/assets')} className={btnPrimary}>
            Back to Register
          </button>
        }
      />
    )
  }

  const status = deriveWarrantyStatus(asset, db.settings.warrantyExpiryWarningDays)
  const daysLeft = getDaysUntil(asset.warrantyEnd)
  const progress = getWarrantyProgress(asset.warrantyStart, asset.warrantyEnd)
  const nextReminder = getNextServiceReminderDate(asset)
  const linkedAmcs = db.amcContracts.filter((c) => c.assetId === asset.id)
  const linkedTickets = db.serviceTickets.filter((t) => t.assetId === asset.id)

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={() => navigate('/assets')}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-navy-900 dark:text-slate-400 dark:hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Asset &amp; Warranty Register
      </button>

      <PageHeader
        title={`${asset.customerAssetId} — ${asset.deviceTypeLabel}`}
        description={`${asset.refId} · Serial ${asset.serialNumber} · ${asset.institutionAlias}`}
        badge={<StatusBadge status={status} />}
        actions={
          <>
            <button type="button" onClick={() => navigate(`/equipment/${asset.serialRecordId}`)} className={btnSecondary}>
              View Catalogue Serial
            </button>
            <button type="button" onClick={() => navigate('/service')} className={btnCyan}>
              <Wrench className="h-3.5 w-3.5" /> Log Service / AMC
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="p-5 lg:col-span-2 space-y-4">
          <h2 className="text-sm font-bold text-navy-900 dark:text-white">Warranty &amp; Installed Site Details</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
            <div><div className="text-slate-400">Customer Asset ID</div><div className="font-mono font-bold mt-0.5">{asset.customerAssetId}</div></div>
            <div><div className="text-slate-400">Serial Number</div><div className="font-mono font-bold text-cyan-700 dark:text-cyan-400 mt-0.5">{asset.serialNumber}</div></div>
            <div><div className="text-slate-400">Model Code</div><div className="font-semibold mt-0.5">{asset.modelCode}</div></div>
            <div><div className="text-slate-400">Installed Site</div><div className="font-semibold mt-0.5">{asset.installedSite}</div></div>
            <div><div className="text-slate-400">Supplier</div><div className="font-semibold mt-0.5">{asset.supplierLabel}</div></div>
            <div><div className="text-slate-400">Handover Ref</div><div className="font-mono font-semibold mt-0.5">{asset.installationRef ?? 'Manual Entry'}</div></div>
          </div>

          <div className="rounded-xl bg-slate-50 p-4 border border-slate-100 dark:bg-slate-950/60 dark:border-slate-800">
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-bold text-navy-900 dark:text-white">Warranty Progress</span>
              <span className="font-bold text-cyan-700 dark:text-cyan-400">
                {daysLeft === null ? '—' : daysLeft < 0 ? `Expired ${Math.abs(daysLeft)} days ago` : `${daysLeft} days remaining`}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className={`h-full rounded-full ${status === 'expired' ? 'bg-rose-500' : status === 'expiring_soon' ? 'bg-amber-500' : 'bg-cyan-600'}`}
                style={{ width: `${progress}%` }}
              />
            </div>
            <div className="mt-2 flex justify-between text-[11px] text-slate-500">
              <span>Start: {formatDate(asset.warrantyStart, db.settings.dateFormat)}</span>
              <span>End: {formatDate(asset.warrantyEnd, db.settings.dateFormat)}</span>
            </div>
          </div>

          <div className="text-xs text-slate-600 dark:text-slate-300">
            <strong className="text-navy-900 dark:text-white">Documentation Note:</strong> {asset.documentationNote || '—'}
          </div>
        </Card>

        <Card className="p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-navy-900 dark:text-white">
            <Calendar className="h-4 w-4 text-cyan-600" /> Service Reminder Interval
          </div>
          <div className="rounded-xl bg-cyan-50/60 border border-cyan-200 p-3.5 text-xs dark:bg-cyan-950/30 dark:border-cyan-900">
            <div className="text-slate-500">Configured Interval</div>
            <div className="text-lg font-bold text-navy-900 dark:text-white">Every {asset.serviceIntervalMonths} months</div>
            <div className="mt-2 pt-2 border-t border-cyan-200/70 dark:border-cyan-800 flex justify-between">
              <span className="text-slate-500">Last Service</span>
              <span className="font-semibold">{asset.lastServiceDate ? formatDate(asset.lastServiceDate, db.settings.dateFormat) : '—'}</span>
            </div>
            <div className="mt-1 flex justify-between">
              <span className="text-slate-500">Next Reminder</span>
              <span className="font-bold text-cyan-700 dark:text-cyan-300">{formatDate(nextReminder, db.settings.dateFormat)}</span>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-navy-900 dark:text-white">
            <ShieldCheck className="h-4 w-4 text-emerald-600" /> AMC Contracts ({linkedAmcs.length})
          </div>
          {linkedAmcs.length === 0 ? (
            <div className="text-xs text-slate-400 py-4">No AMC contracts linked yet.</div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {linkedAmcs.map((c) => (
                <div key={c.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-navy-900 dark:text-white">{c.refId} · {c.contractPlan}</div>
                    <div className="text-[11px] text-slate-500">{formatDate(c.startDate)} → {formatDate(c.endDate)} · {formatINR(c.renewalValue)}</div>
                  </div>
                  <StatusBadge status={c.status} />
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-navy-900 dark:text-white">
            <Wrench className="h-4 w-4 text-cyan-600" /> Service Tickets ({linkedTickets.length})
          </div>
          {linkedTickets.length === 0 ? (
            <div className="text-xs text-slate-400 py-4">No service visits logged yet.</div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {linkedTickets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => navigate(`/service/${t.id}`)}
                  className="w-full py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50 rounded-lg px-1.5 -mx-1.5 dark:hover:bg-slate-800/50"
                >
                  <div>
                    <div className="font-semibold text-navy-900 dark:text-white">{t.refId} · {t.assignedTechnician}</div>
                    <div className="text-[11px] text-slate-500">{formatDate(t.visitDate)} · {t.issueNote}</div>
                  </div>
                  <StatusBadge status={t.status} />
                </button>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
