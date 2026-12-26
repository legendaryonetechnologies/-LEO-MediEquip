import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, Copy, Archive, RotateCcw, FileText, CalendarCheck2, ShieldCheck, History } from 'lucide-react'
import { useAppStore } from '@/store/useAppStore'
import { ROLES } from '@/lib/roles'
import { Card, EmptyState, PageHeader, StatusBadge, btnPrimary, btnSecondary } from '@/components/ui/primitives'
import { formatDate, formatDateTime, formatINR } from '@/lib/utils'

export function EquipmentDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { db, duplicateEquipment, archiveEquipment, pushToast } = useAppStore()
  const perms = ROLES[db.activeRole].permissions.equipment

  const eq = db.equipment.find((e) => e.id === id)
  if (!eq) {
    return (
      <EmptyState
        icon={<ArrowLeft className="h-6 w-6" />}
        title="Equipment record not found"
        description="The serial record may have been removed or the URL is invalid."
        action={
          <button type="button" onClick={() => navigate('/equipment')} className={btnPrimary}>
            Back to Catalogue
          </button>
        }
      />
    )
  }

  const branch = db.branches.find((b) => b.id === eq.branchId)
  const linkedQuote = eq.linkedQuoteId ? db.quotations.find((q) => q.id === eq.linkedQuoteId) : undefined
  const linkedInst = eq.linkedInstallationId ? db.installations.find((i) => i.id === eq.linkedInstallationId) : undefined
  const linkedAsset = eq.linkedAssetId ? db.assets.find((a) => a.id === eq.linkedAssetId) : undefined
  const model = db.models.find((m) => m.id === eq.modelId)

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={() => navigate('/equipment')}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-navy-900 dark:text-slate-400 dark:hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Equipment Catalogue
      </button>

      <PageHeader
        title={`${eq.deviceTypeLabel} — ${eq.modelCode}`}
        description={`Serial ${eq.serialNumber} · ${eq.refId}`}
        badge={<StatusBadge status={eq.stockStatus} />}
        actions={
          <>
            {perms.create && (
              <button
                type="button"
                onClick={() => {
                  const res = duplicateEquipment(eq.id)
                  if (res.ok && res.data) {
                    pushToast({ title: 'Duplicated serial unit', description: res.data.serialNumber, type: 'success' })
                    navigate(`/equipment/${res.data.id}`)
                  }
                }}
                className={btnSecondary}
              >
                <Copy className="h-3.5 w-3.5" /> Duplicate
              </button>
            )}
            {perms.archive && (
              <button
                type="button"
                onClick={() => {
                  const res = archiveEquipment(eq.id, eq.stockStatus !== 'archived')
                  if (!res.ok) pushToast({ title: 'Action blocked', description: res.error, type: 'error' })
                  else pushToast({ title: eq.stockStatus === 'archived' ? 'Restored' : 'Archived', type: 'success' })
                }}
                className={btnSecondary}
              >
                {eq.stockStatus === 'archived' ? (
                  <>
                    <RotateCcw className="h-3.5 w-3.5" /> Restore
                  </>
                ) : (
                  <>
                    <Archive className="h-3.5 w-3.5" /> Archive
                  </>
                )}
              </button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="p-5 lg:col-span-2 space-y-4">
          <h2 className="text-sm font-bold text-navy-900 dark:text-white">Serial Specifications &amp; Registry Info</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <div className="text-slate-400">Reference ID</div>
              <div className="font-mono font-bold text-navy-900 dark:text-white mt-0.5">{eq.refId}</div>
            </div>
            <div>
              <div className="text-slate-400">Serial Number</div>
              <div className="font-mono font-bold text-cyan-700 dark:text-cyan-400 mt-0.5">{eq.serialNumber}</div>
            </div>
            <div>
              <div className="text-slate-400">Manufacturer</div>
              <div className="font-semibold mt-0.5">{eq.manufacturerLabel}</div>
            </div>
            <div>
              <div className="text-slate-400">Capacity / Spec Label</div>
              <div className="font-semibold mt-0.5">{eq.capacityValue} {eq.capacityUnit}</div>
            </div>
            <div>
              <div className="text-slate-400">Purchase Date</div>
              <div className="font-semibold mt-0.5">{formatDate(eq.purchaseDate, db.settings.dateFormat)}</div>
            </div>
            <div>
              <div className="text-slate-400">Warranty Term</div>
              <div className="font-semibold mt-0.5">{eq.warrantyMonths} months</div>
            </div>
            <div>
              <div className="text-slate-400">List Price (INR)</div>
              <div className="font-bold text-navy-900 dark:text-white tabular-nums mt-0.5">{formatINR(eq.price)}</div>
            </div>
            <div>
              <div className="text-slate-400">Branch / Depot</div>
              <div className="font-semibold mt-0.5">{branch?.name ?? eq.branchId}</div>
            </div>
            <div>
              <div className="text-slate-400">Supplier</div>
              <div className="font-semibold mt-0.5">{eq.supplierName}</div>
            </div>
          </div>

          {model?.specSummary && (
            <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-950/60 dark:text-slate-300 border border-slate-100 dark:border-slate-800">
              <strong className="text-navy-900 dark:text-white">Entered Model Spec:</strong> {model.specSummary}
            </div>
          )}

          {eq.notes && (
            <div className="text-xs text-slate-600 dark:text-slate-300">
              <strong className="text-navy-900 dark:text-white">Notes:</strong> {eq.notes}
            </div>
          )}
        </Card>

        {/* Linked Records */}
        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-bold text-navy-900 dark:text-white">Lifecycle Links</h2>

          <div className="space-y-2.5 text-xs">
            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <div className="flex items-center gap-1.5 font-semibold text-slate-500">
                <FileText className="h-3.5 w-3.5 text-cyan-600" /> Quotation
              </div>
              {linkedQuote ? (
                <button
                  type="button"
                  onClick={() => navigate(`/quotations/${linkedQuote.id}`)}
                  className="mt-1 font-semibold text-cyan-700 hover:underline dark:text-cyan-400"
                >
                  {linkedQuote.refId} — {linkedQuote.institutionAlias}
                </button>
              ) : (
                <div className="mt-1 text-slate-400">Not allocated to any quotation.</div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <div className="flex items-center gap-1.5 font-semibold text-slate-500">
                <CalendarCheck2 className="h-3.5 w-3.5 text-navy-700 dark:text-cyan-400" /> Installation / Handover
              </div>
              {linkedInst ? (
                <button
                  type="button"
                  onClick={() => navigate(`/installations/${linkedInst.id}`)}
                  className="mt-1 font-semibold text-cyan-700 hover:underline dark:text-cyan-400"
                >
                  {linkedInst.refId} ({linkedInst.status.replace(/_/g, ' ')})
                </button>
              ) : (
                <div className="mt-1 text-slate-400">No handover scheduled yet.</div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <div className="flex items-center gap-1.5 font-semibold text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> Asset &amp; Warranty Record
              </div>
              {linkedAsset ? (
                <button
                  type="button"
                  onClick={() => navigate(`/assets/${linkedAsset.id}`)}
                  className="mt-1 font-semibold text-cyan-700 hover:underline dark:text-cyan-400"
                >
                  {linkedAsset.refId} · Ends {formatDate(linkedAsset.warrantyEnd, db.settings.dateFormat)}
                </button>
              ) : (
                <div className="mt-1 text-slate-400">Created automatically upon handover completion.</div>
              )}
            </div>
          </div>
        </Card>
      </div>

      {/* Revisions */}
      <Card className="p-5">
        <div className="mb-3 flex items-center gap-2">
          <History className="h-4 w-4 text-cyan-600" />
          <h2 className="text-sm font-bold text-navy-900 dark:text-white">Revision History</h2>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {eq.revisions.map((rev) => (
            <div key={rev.version} className="flex flex-col sm:flex-row sm:items-center sm:justify-between py-2 gap-1">
              <div>
                <span className="font-mono font-bold text-navy-900 dark:text-cyan-300">v{rev.version}</span>{' '}
                <span className="text-slate-700 dark:text-slate-200">{rev.summary}</span>
              </div>
              <div className="text-slate-400">
                {rev.actorRole} · {formatDateTime(rev.timestamp)}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
