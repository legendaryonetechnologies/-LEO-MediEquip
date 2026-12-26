import { useState, type ChangeEvent } from 'react'
import {
  Building2,
  Shield,
  Sliders,
  Database,
  Download,
  Upload,
  RotateCcw,
  History,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react'
import { useAppStore } from '@/store/useAppStore'
import { ROLE_LIST, ROLES } from '@/lib/roles'
import { validateDatabaseBackup } from '@/lib/storage'
import {
  Card,
  PageHeader,
  btnCyan,
  btnPrimary,
  btnSecondary,
  inputCls,
  labelCls,
} from '@/components/ui/primitives'
import { ConfirmDialog } from '@/components/ui/Modal'
import { downloadBlob, formatDateTime } from '@/lib/utils'

type SettingsTab = 'profile' | 'rules' | 'roles' | 'data' | 'activity'

export function SettingsPage() {
  const { db, updateSettings, setActiveRole, toggleTheme, restoreBackup, resetDemoData, pushToast } =
    useAppStore()
  const perms = ROLES[db.activeRole].permissions.settings

  const [tab, setTab] = useState<SettingsTab>('profile')
  const [companyName, setCompanyName] = useState(db.settings.companyName)
  const [gstinDemo, setGstinDemo] = useState(db.settings.gstinDemo)
  const [address, setAddress] = useState(db.settings.address)
  const [cityState, setCityState] = useState(db.settings.cityState)
  const [phone, setPhone] = useState(db.settings.phone)
  const [email, setEmail] = useState(db.settings.email)
  const [footerNote, setFooterNote] = useState(db.settings.invoiceFooterNote)

  const [taxRate, setTaxRate] = useState(db.settings.defaultTaxRatePercent)
  const [warrantyMonths, setWarrantyMonths] = useState(db.settings.defaultWarrantyMonths)
  const [warningDays, setWarningDays] = useState(db.settings.warrantyExpiryWarningDays)
  const [serviceInterval, setServiceInterval] = useState(db.settings.defaultServiceIntervalMonths)
  const [dateFormat, setDateFormat] = useState(db.settings.dateFormat)

  const [restorePreview, setRestorePreview] = useState<{ raw: unknown; errors: string[]; valid: boolean; summary?: string } | null>(null)
  const [resetOpen, setResetOpen] = useState(false)

  const handleSaveProfile = () => {
    const res = updateSettings({
      companyName,
      gstinDemo,
      address,
      cityState,
      phone,
      email,
      invoiceFooterNote: footerNote,
    })
    if (!res.ok) pushToast({ title: 'Permission denied', description: res.error, type: 'error' })
    else pushToast({ title: 'Business profile saved', description: 'Reflected immediately in printable documents.', type: 'success' })
  }

  const handleSaveRules = () => {
    const res = updateSettings({
      defaultTaxRatePercent: Math.max(0, Math.min(28, taxRate)),
      defaultWarrantyMonths: Math.max(1, warrantyMonths),
      warrantyExpiryWarningDays: Math.max(7, warningDays),
      defaultServiceIntervalMonths: Math.max(1, serviceInterval),
      dateFormat,
    })
    if (!res.ok) pushToast({ title: 'Permission denied', description: res.error, type: 'error' })
    else pushToast({ title: 'Business rules saved', type: 'success' })
  }

  const handleExportJson = () => {
    const json = JSON.stringify(db, null, 2)
    downloadBlob(json, `leo-mediequip-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json')
    pushToast({ title: 'JSON backup exported', description: 'Saved complete local state snapshot.', type: 'success' })
  }

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const parsed = JSON.parse(text)
      const check = validateDatabaseBackup(parsed)
      setRestorePreview({
        raw: parsed,
        valid: check.valid,
        errors: check.errors,
        summary: check.summary
          ? `${check.summary.equipment} serials · ${check.summary.quotations} quotes · ${check.summary.assets} assets · ${check.summary.invoices} invoices`
          : undefined,
      })
    } catch {
      setRestorePreview({
        raw: null,
        valid: false,
        errors: ['Could not parse file as valid JSON.'],
      })
    }
    e.target.value = ''
  }

  const confirmRestore = () => {
    if (!restorePreview?.valid) return
    const res = restoreBackup(restorePreview.raw)
    if (!res.ok) pushToast({ title: 'Restore rejected', description: res.error, type: 'error' })
    else pushToast({ title: 'Backup restored successfully', type: 'success' })
    setRestorePreview(null)
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Settings & Data Management"
        description="Configure business profile, numbering/rules, demo roles, JSON backups, and activity log."
      />

      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 dark:border-slate-800 dark:bg-slate-900">
        {[
          { id: 'profile', label: 'Business Profile', icon: Building2 },
          { id: 'rules', label: 'Rules & Formatting', icon: Sliders },
          { id: 'roles', label: 'Roles & Permissions', icon: Shield },
          { id: 'data', label: 'Backup & Data', icon: Database },
          { id: 'activity', label: 'Activity Log', icon: History },
        ].map((t) => {
          const Icon = t.icon
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as SettingsTab)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                tab === t.id ? 'bg-navy-900 text-white dark:bg-cyan-600' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          )
        })}
      </div>

      {tab === 'profile' && (
        <Card className="p-5 space-y-4 max-w-3xl">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label className={labelCls}>Company Name</label><input type="text" value={companyName} onChange={(e) => setCompanyName(e.target.value)} className={inputCls} /></div>
            <div><label className={labelCls}>GSTIN (DEMO label)</label><input type="text" value={gstinDemo} onChange={(e) => setGstinDemo(e.target.value)} className={inputCls} /></div>
            <div className="sm:col-span-2"><label className={labelCls}>Address</label><input type="text" value={address} onChange={(e) => setAddress(e.target.value)} className={inputCls} /></div>
            <div><label className={labelCls}>City &amp; State</label><input type="text" value={cityState} onChange={(e) => setCityState(e.target.value)} className={inputCls} /></div>
            <div><label className={labelCls}>Phone</label><input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} /></div>
            <div className="sm:col-span-2"><label className={labelCls}>Email</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} /></div>
            <div className="sm:col-span-2"><label className={labelCls}>Printable Document Footer Note</label><textarea rows={2} value={footerNote} onChange={(e) => setFooterNote(e.target.value)} className={inputCls} /></div>
          </div>
          <div className="flex items-center justify-between pt-2">
            <span className="text-[11px] text-slate-400">
              {perms.edit ? 'Changes reflect in printable quotations, handovers, service reports & invoices.' : 'Switch to Supplier Owner role to edit settings.'}
            </span>
            <button type="button" disabled={!perms.edit} onClick={handleSaveProfile} className={btnPrimary}>
              Save Profile
            </button>
          </div>
        </Card>
      )}

      {tab === 'rules' && (
        <Card className="p-5 space-y-4 max-w-3xl">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label className={labelCls}>Default Demo Tax / GST (%)</label><input type="number" min={0} max={28} value={taxRate} onChange={(e) => setTaxRate(Number(e.target.value))} className={inputCls} /></div>
            <div><label className={labelCls}>Default Warranty Term (Months)</label><input type="number" min={1} value={warrantyMonths} onChange={(e) => setWarrantyMonths(Number(e.target.value))} className={inputCls} /></div>
            <div><label className={labelCls}>Warranty Expiry Warning (Days)</label><input type="number" min={7} value={warningDays} onChange={(e) => setWarningDays(Number(e.target.value))} className={inputCls} /></div>
            <div><label className={labelCls}>Default Service Reminder Interval (Months)</label><input type="number" min={1} value={serviceInterval} onChange={(e) => setServiceInterval(Number(e.target.value))} className={inputCls} /></div>
            <div>
              <label className={labelCls}>Date Display Format</label>
              <select value={dateFormat} onChange={(e) => setDateFormat(e.target.value as typeof dateFormat)} className={inputCls}>
                <option value="dd MMM yyyy">26 Dec 2026</option>
                <option value="dd/MM/yyyy">26/12/2026</option>
                <option value="yyyy-MM-dd">2026-12-26</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Appearance Theme</label>
              <button type="button" onClick={toggleTheme} className={`${btnSecondary} w-full`}>
                Current: {db.settings.theme === 'dark' ? 'Dark Mode' : 'Light Mode'} (Click to Switch)
              </button>
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3.5 text-xs dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
            <div className="font-bold text-navy-900 dark:text-white mb-2">Active Numbering Formats</div>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 font-mono text-[11px] text-cyan-700 dark:text-cyan-400">
              <span>{db.settings.numbering.equipmentPrefix}0001</span>
              <span>{db.settings.numbering.quotationPrefix}0001</span>
              <span>{db.settings.numbering.installationPrefix}0001</span>
              <span>{db.settings.numbering.assetPrefix}0001</span>
              <span>{db.settings.numbering.invoicePrefix}0001</span>
            </div>
          </div>
          <div className="flex justify-end">
            <button type="button" disabled={!perms.edit} onClick={handleSaveRules} className={btnPrimary}>
              Save Rules
            </button>
          </div>
        </Card>
      )}

      {tab === 'roles' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
            <strong>Simulated Frontend Controls Only:</strong> Role switching is provided purely to demonstrate operational workflows. It is not production authentication or security.
          </div>
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950">
                  <tr>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-3 py-3 text-center">Equipment</th>
                    <th className="px-3 py-3 text-center">Quotes</th>
                    <th className="px-3 py-3 text-center">Installations</th>
                    <th className="px-3 py-3 text-center">Assets</th>
                    <th className="px-3 py-3 text-center">Service</th>
                    <th className="px-3 py-3 text-center">Billing</th>
                    <th className="px-4 py-3 text-right">Session</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {ROLE_LIST.map((r) => (
                    <tr key={r.id} className={r.id === db.activeRole ? 'bg-cyan-50/50 dark:bg-cyan-950/20' : ''}>
                      <td className="px-4 py-3">
                        <div className="font-bold text-navy-900 dark:text-white">{r.label}</div>
                        <div className="text-[11px] text-slate-500 max-w-xs">{r.description}</div>
                      </td>
                      <td className="px-3 py-3 text-center">{r.permissions.equipment.create ? 'Full' : r.permissions.equipment.view ? 'View' : '—'}</td>
                      <td className="px-3 py-3 text-center">{r.permissions.quotations.approve ? 'Approve' : r.permissions.quotations.create ? 'Edit' : r.permissions.quotations.view ? 'View' : '—'}</td>
                      <td className="px-3 py-3 text-center">{r.permissions.installations.complete ? 'Full' : r.permissions.installations.view ? 'View' : '—'}</td>
                      <td className="px-3 py-3 text-center">{r.permissions.assets.create ? 'Full' : r.permissions.assets.edit ? 'Edit' : 'View'}</td>
                      <td className="px-3 py-3 text-center">{r.permissions.service.complete ? 'Full' : r.permissions.service.view ? 'View' : '—'}</td>
                      <td className="px-3 py-3 text-center">{r.permissions.billing.reverse ? 'Full' : r.permissions.billing.view ? 'View' : '—'}</td>
                      <td className="px-4 py-3 text-right">
                        {r.id === db.activeRole ? (
                          <span className="inline-flex items-center gap-1 text-emerald-600 font-bold text-[11px]">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Active
                          </span>
                        ) : (
                          <button type="button" onClick={() => setActiveRole(r.id)} className={btnSecondary}>
                            Switch
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {tab === 'data' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="p-5 space-y-3">
            <h3 className="text-sm font-bold text-navy-900 dark:text-white">Export JSON Backup</h3>
            <p className="text-xs text-slate-500">
              Download the entire localStorage database (schema v{db.schemaVersion}) including all edited records, revisions, and settings.
            </p>
            <button type="button" onClick={handleExportJson} className={btnCyan}>
              <Download className="h-3.5 w-3.5" /> Download Backup (.json)
            </button>
          </Card>

          <Card className="p-5 space-y-3">
            <h3 className="text-sm font-bold text-navy-900 dark:text-white">Restore / Import JSON Backup</h3>
            <p className="text-xs text-slate-500">
              Validates schema structure, duplicate serial numbers, and foreign-key links before overwriting existing data.
            </p>
            <label className={`${btnSecondary} cursor-pointer inline-flex`}>
              <Upload className="h-3.5 w-3.5" /> Choose Backup File
              <input type="file" accept=".json,application/json" onChange={handleImportFile} className="sr-only" />
            </label>

            {restorePreview && (
              <div
                className={`rounded-xl border p-3 text-xs space-y-2 ${
                  restorePreview.valid
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-rose-200 bg-rose-50 text-rose-900'
                }`}
              >
                {restorePreview.valid ? (
                  <>
                    <div className="font-bold flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Backup valid &amp; ready to restore
                    </div>
                    <div>{restorePreview.summary}</div>
                    <div className="flex gap-2">
                      <button type="button" onClick={confirmRestore} className={btnPrimary}>Confirm Restore</button>
                      <button type="button" onClick={() => setRestorePreview(null)} className={btnSecondary}>Cancel</button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="font-bold flex items-center gap-1.5">
                      <AlertTriangle className="h-4 w-4 text-rose-600" /> Restore blocked (invalid backup)
                    </div>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {restorePreview.errors.slice(0, 5).map((err, i) => <li key={i}>{err}</li>)}
                    </ul>
                    <button type="button" onClick={() => setRestorePreview(null)} className={btnSecondary}>Dismiss</button>
                  </>
                )}
              </div>
            )}
          </Card>

          <Card className="p-5 space-y-3 md:col-span-2 border-rose-200/80 dark:border-rose-900/50">
            <h3 className="text-sm font-bold text-rose-700 dark:text-rose-400">Reset Demo Data</h3>
            <p className="text-xs text-slate-500">
              Restores all synthetic seed records, branches, warranties, contracts, and settings to the default demo snapshot. All local changes will be lost.
            </p>
            <button
              type="button"
              onClick={() => setResetOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data
            </button>
          </Card>
        </div>
      )}

      {tab === 'activity' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Module</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Ref</th>
                  <th className="px-4 py-3">Details</th>
                  <th className="px-4 py-3">Demo Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {db.activityLog.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{formatDateTime(a.timestamp)}</td>
                    <td className="px-4 py-2.5 font-semibold uppercase text-[10px] text-cyan-700 dark:text-cyan-400">{a.module}</td>
                    <td className="px-4 py-2.5 font-semibold text-navy-900 dark:text-white">{a.action}</td>
                    <td className="px-4 py-2.5 font-mono">{a.entityRef}</td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{a.details}</td>
                    <td className="px-4 py-2.5 text-slate-500">{a.actorName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={resetOpen}
        title="Reset All Demo Data?"
        description="This will replace all records in your browser's localStorage with the original synthetic LEO MediEquip demo dataset."
        confirmLabel="Yes, Reset Everything"
        variant="danger"
        onCancel={() => setResetOpen(false)}
        onConfirm={() => {
          resetDemoData()
          setResetOpen(false)
        }}
      />
    </div>
  )
}
