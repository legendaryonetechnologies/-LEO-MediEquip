import { create } from 'zustand'
import { addMonths, format } from 'date-fns'
import type {
  AMCContract,
  ActivityEntry,
  AppDatabase,
  AssetWarrantyRecord,
  Branch,
  BusinessSettings,
  CustomerInstitution,
  EquipmentSerial,
  HandoverChecklistItem,
  Installation,
  InvoiceRecord,
  PaymentEntry,
  Quotation,
  QuoteLineItem,
  RoleId,
  ServiceTicket,
  StockStatus,
  SupplierPO,
} from '@/types/domain'
import { loadDatabase, saveDatabase, validateDatabaseBackup } from '@/lib/storage'
import { createSeedDatabase } from '@/data/seed'
import {
  calculateInvoiceTotals,
  calculateQuoteTotals,
} from '@/lib/businessRules'
import { ROLES } from '@/lib/roles'
import { makeId, nextRefNumber, nowISO, roundCurrency, todayISO } from '@/lib/utils'

export interface ToastMessage {
  id: string
  title: string
  description?: string
  type: 'success' | 'error' | 'warning' | 'info'
}

interface ActionResult<T = void> {
  ok: boolean
  error?: string
  data?: T
}

interface AppState {
  db: AppDatabase
  toasts: ToastMessage[]
  sidebarCollapsed: boolean
  mobileMenuOpen: boolean

  // UI chrome
  setSidebarCollapsed: (collapsed: boolean) => void
  setMobileMenuOpen: (open: boolean) => void
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void
  dismissToast: (id: string) => void

  // Role & theme
  setActiveRole: (role: RoleId) => void
  toggleTheme: () => void

  // Equipment CRUD
  addEquipment: (input: {
    modelId: string
    serialNumber: string
    purchaseDate: string
    warrantyMonths: number
    price: number
    branchId: string
    supplierName: string
    notes?: string
    stockStatus?: StockStatus
  }) => ActionResult<EquipmentSerial>
  updateEquipment: (id: string, patch: Partial<EquipmentSerial>) => ActionResult
  archiveEquipment: (id: string, archive: boolean) => ActionResult
  duplicateEquipment: (id: string) => ActionResult<EquipmentSerial>
  bulkImportEquipment: (rows: Array<{
    modelCode: string
    deviceTypeLabel: string
    manufacturerLabel: string
    serialNumber: string
    capacityValue: number
    capacityUnit: string
    purchaseDate: string
    warrantyMonths: number
    price: number
    branchCode: string
    supplierName: string
    notes?: string
  }>) => ActionResult<{ added: number; skipped: number }>

  // Customers CRUD
  addCustomer: (input: Omit<CustomerInstitution, 'id' | 'refId' | 'createdAt' | 'updatedAt' | 'archived'>) => ActionResult<CustomerInstitution>
  updateCustomer: (id: string, patch: Partial<CustomerInstitution>) => ActionResult

  // Quotations CRUD & workflow
  addQuotation: (input: {
    customerId: string
    requirementNote: string
    lineItems: Array<{
      modelId: string
      qty: number
      unitPriceSnapshot?: number
      serviceAddOn: string
      serviceAddOnAmount: number
    }>
    taxRatePercent?: number
    validityDate: string
    branchId: string
    submitForApproval?: boolean
  }) => ActionResult<Quotation>
  updateQuotation: (id: string, patch: {
    requirementNote?: string
    validityDate?: string
    taxRatePercent?: number
    lineItems?: QuoteLineItem[]
  }) => ActionResult
  submitQuotationForApproval: (id: string) => ActionResult
  reviewQuotation: (id: string, decision: 'approved' | 'rejected', note: string) => ActionResult
  allocateSerialsToQuote: (quoteId: string, serialIds: string[]) => ActionResult
  cancelQuotation: (id: string, reason: string) => ActionResult
  archiveQuotation: (id: string, archive: boolean) => ActionResult

  // Installations & Handover
  scheduleInstallation: (input: {
    quoteId: string
    serialIds: string[]
    appointmentDate: string
    appointmentTime: string
    installerName: string
    installationNote?: string
  }) => ActionResult<Installation>
  updateInstallation: (id: string, patch: Partial<Installation>) => ActionResult
  toggleChecklistItem: (installationId: string, itemId: string, note?: string) => ActionResult
  completeHandover: (installationId: string, handoverDate: string, note?: string) => ActionResult<{ assetsCreated: number }>
  archiveInstallation: (id: string, archive: boolean) => ActionResult

  // Assets & Warranty
  addAssetManual: (input: {
    customerAssetId: string
    serialRecordId: string
    customerId: string
    installedSite: string
    branchId: string
    warrantyStart: string
    warrantyEnd: string
    supplierLabel: string
    serviceIntervalMonths: number
    documentationNote?: string
  }) => ActionResult<AssetWarrantyRecord>
  updateAsset: (id: string, patch: Partial<AssetWarrantyRecord>) => ActionResult
  archiveAsset: (id: string, archive: boolean) => ActionResult

  // AMC Contracts & Service Tickets
  addAMCContract: (input: {
    assetId: string
    contractPlan: string
    coverageNote: string
    startDate: string
    endDate: string
    renewalValue: number
  }) => ActionResult<AMCContract>
  renewAMCContract: (id: string, newStartDate: string, newEndDate: string, renewalValue: number) => ActionResult<AMCContract>
  updateAMCStatus: (id: string, status: AMCContract['status']) => ActionResult
  addServiceTicket: (input: {
    assetId: string
    amcContractId?: string
    assignedTechnician: string
    visitDate: string
    priority: ServiceTicket['priority']
    issueNote: string
    observationNote?: string
    serviceFee: number
  }) => ActionResult<ServiceTicket>
  updateServiceTicket: (id: string, patch: Partial<ServiceTicket>) => ActionResult
  completeServiceTicket: (id: string, observationNote: string, completedDate: string) => ActionResult
  archiveServiceTicket: (id: string, archive: boolean) => ActionResult

  // Billing & Supplier POs
  createInvoice: (input: {
    customerId: string
    quoteId?: string
    installationId?: string
    serviceTicketId?: string
    equipmentAmount: number
    serviceFee: number
    warrantyAdjustment: number
    warrantyAdjustmentReason: string
    taxRatePercent: number
    dueDate: string
    issueDate: string
    notes?: string
    postImmediately?: boolean
  }) => ActionResult<InvoiceRecord>
  postInvoice: (id: string) => ActionResult
  recordPayment: (invoiceId: string, payment: Omit<PaymentEntry, 'id' | 'recordedByRole'>) => ActionResult
  reverseOrVoidInvoice: (invoiceId: string, action: 'voided' | 'reversed', reason: string) => ActionResult
  addSupplierPO: (input: {
    supplierName: string
    branchId: string
    orderDate: string
    expectedDate: string
    modelId: string
    qty: number
    unitCost: number
    notes?: string
  }) => ActionResult<SupplierPO>
  receiveSupplierPO: (poId: string, receiptRef: string, createSerials: boolean) => ActionResult<{ serialsCreated: number }>

  // Settings & Data Management
  updateSettings: (patch: Partial<BusinessSettings>) => ActionResult
  addBranch: (branch: Omit<Branch, 'id'>) => ActionResult
  restoreBackup: (json: unknown) => ActionResult
  resetDemoData: () => void
}

function logActivity(
  db: AppDatabase,
  entry: Omit<ActivityEntry, 'id' | 'timestamp' | 'actorRole' | 'actorName'>,
): ActivityEntry[] {
  const role = ROLES[db.activeRole]
  const next: ActivityEntry = {
    ...entry,
    id: makeId('act'),
    timestamp: nowISO(),
    actorRole: db.activeRole,
    actorName: role.label,
  }
  return [next, ...db.activityLog].slice(0, 250)
}

function persist(set: (partial: Partial<AppState>) => void, nextDb: AppDatabase) {
  const stamped: AppDatabase = { ...nextDb, lastSavedAt: nowISO() }
  saveDatabase(stamped)
  set({ db: stamped })
}

export const useAppStore = create<AppState>((set, get) => {
  const initialDb = loadDatabase()
  // Sync theme class on startup
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', initialDb.settings.theme === 'dark')
  }

  return {
    db: initialDb,
    toasts: [],
    sidebarCollapsed: false,
    mobileMenuOpen: false,

    setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
    setMobileMenuOpen: (open) => set({ mobileMenuOpen: open }),

    pushToast: (toast) => {
      const id = makeId('toast')
      set((state) => ({ toasts: [...state.toasts, { ...toast, id }] }))
      window.setTimeout(() => {
        set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }))
      }, 4200)
    },

    dismissToast: (id) =>
      set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),

    setActiveRole: (role) => {
      const db = get().db
      const next: AppDatabase = {
        ...db,
        activeRole: role,
        activityLog: logActivity(db, {
          module: 'system',
          entityType: 'RoleSession',
          entityId: role,
          entityRef: ROLES[role].label,
          action: 'Role Switched',
          details: `Switched demo session to ${ROLES[role].label} (frontend-only simulation).`,
          severity: 'info',
        }),
      }
      persist(set, next)
      get().pushToast({
        title: `Switched to ${ROLES[role].label}`,
        description: 'Permissions updated for this demo session.',
        type: 'info',
      })
    },

    toggleTheme: () => {
      const db = get().db
      const nextTheme = db.settings.theme === 'dark' ? 'light' : 'dark'
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', nextTheme === 'dark')
      }
      persist(set, {
        ...db,
        settings: { ...db.settings, theme: nextTheme },
      })
    },

    addEquipment: (input) => {
      const db = get().db
      const perms = ROLES[db.activeRole].permissions.equipment
      if (!perms.create) {
        return { ok: false, error: 'Current demo role cannot register new equipment.' }
      }
      const serialClean = input.serialNumber.trim()
      if (!serialClean) return { ok: false, error: 'Serial number is required.' }
      if (db.equipment.some((e) => e.serialNumber.toLowerCase() === serialClean.toLowerCase())) {
        return { ok: false, error: `Serial number "${serialClean}" already exists in the registry.` }
      }
      const model = db.models.find((m) => m.id === input.modelId)
      if (!model) return { ok: false, error: 'Selected equipment model was not found.' }
      if (input.price < 0 || input.warrantyMonths < 0) {
        return { ok: false, error: 'Price and warranty months must be non-negative.' }
      }

      const refId = nextRefNumber(
        db.settings.numbering.equipmentPrefix,
        db.equipment.map((e) => e.refId),
      )
      const ts = nowISO()
      const record: EquipmentSerial = {
        id: makeId('eq'),
        refId,
        modelId: model.id,
        modelCode: model.modelCode,
        deviceTypeLabel: model.deviceTypeLabel,
        manufacturerLabel: model.manufacturerLabel,
        serialNumber: serialClean,
        capacityValue: model.capacityValue,
        capacityUnit: model.capacityUnit,
        purchaseDate: input.purchaseDate || todayISO(),
        warrantyMonths: input.warrantyMonths,
        price: roundCurrency(input.price),
        stockStatus: input.stockStatus ?? 'in_stock',
        branchId: input.branchId,
        supplierName: input.supplierName,
        notes: input.notes?.trim() ?? '',
        revisions: [
          {
            version: 1,
            timestamp: ts,
            actorRole: db.activeRole,
            summary: 'Registered serial unit in catalogue',
          },
        ],
        createdAt: ts,
        updatedAt: ts,
      }

      persist(set, {
        ...db,
        equipment: [record, ...db.equipment],
        activityLog: logActivity(db, {
          module: 'equipment',
          entityType: 'EquipmentSerial',
          entityId: record.id,
          entityRef: record.refId,
          action: 'Created',
          details: `Registered ${record.modelCode} serial ${record.serialNumber}.`,
          severity: 'success',
        }),
      })
      return { ok: true, data: record }
    },

    updateEquipment: (id, patch) => {
      const db = get().db
      if (!ROLES[db.activeRole].permissions.equipment.edit) {
        return { ok: false, error: 'Current demo role cannot edit equipment records.' }
      }
      const existing = db.equipment.find((e) => e.id === id)
      if (!existing) return { ok: false, error: 'Equipment record not found.' }
      if (
        patch.serialNumber &&
        patch.serialNumber.trim().toLowerCase() !== existing.serialNumber.toLowerCase() &&
        db.equipment.some(
          (e) => e.id !== id && e.serialNumber.toLowerCase() === patch.serialNumber!.trim().toLowerCase(),
        )
      ) {
        return { ok: false, error: `Serial number "${patch.serialNumber}" is already assigned.` }
      }
      const ts = nowISO()
      const updated: EquipmentSerial = {
        ...existing,
        ...patch,
        serialNumber: patch.serialNumber ? patch.serialNumber.trim() : existing.serialNumber,
        price: patch.price !== undefined ? roundCurrency(Math.max(0, patch.price)) : existing.price,
        revisions: [
          ...existing.revisions,
          {
            version: existing.revisions.length + 1,
            timestamp: ts,
            actorRole: db.activeRole,
            summary: 'Updated equipment record',
          },
        ],
        updatedAt: ts,
      }
      persist(set, {
        ...db,
        equipment: db.equipment.map((e) => (e.id === id ? updated : e)),
        activityLog: logActivity(db, {
          module: 'equipment',
          entityType: 'EquipmentSerial',
          entityId: id,
          entityRef: updated.refId,
          action: 'Updated',
          details: `Updated details for ${updated.serialNumber}.`,
          severity: 'info',
        }),
      })
      return { ok: true }
    },

    archiveEquipment: (id, archive) => {
      const db = get().db
      if (!ROLES[db.activeRole].permissions.equipment.archive) {
        return { ok: false, error: 'Current demo role cannot archive equipment records.' }
      }
      const eq = db.equipment.find((e) => e.id === id)
      if (!eq) return { ok: false, error: 'Record not found.' }
      if (archive && (eq.stockStatus === 'reserved' || eq.stockStatus === 'installed')) {
        return { ok: false, error: 'Cannot archive a unit that is currently reserved or installed.' }
      }
      const nextStatus: StockStatus = archive ? 'archived' : 'in_stock'
      persist(set, {
        ...db,
        equipment: db.equipment.map((e) =>
          e.id === id ? { ...e, stockStatus: nextStatus, updatedAt: nowISO() } : e,
        ),
        activityLog: logActivity(db, {
          module: 'equipment',
          entityType: 'EquipmentSerial',
          entityId: id,
          entityRef: eq.refId,
          action: archive ? 'Archived' : 'Restored',
          details: archive ? `Archived serial ${eq.serialNumber}.` : `Restored ${eq.serialNumber} to stock.`,
          severity: archive ? 'warning' : 'success',
        }),
      })
      return { ok: true }
    },

    duplicateEquipment: (id) => {
      const db = get().db
      const src = db.equipment.find((e) => e.id === id)
      if (!src) return { ok: false, error: 'Source record not found.' }
      const suffix = Math.floor(100 + Math.random() * 899)
      return get().addEquipment({
        modelId: src.modelId,
        serialNumber: `${src.serialNumber}-COPY-${suffix}`,
        purchaseDate: todayISO(),
        warrantyMonths: src.warrantyMonths,
        price: src.price,
        branchId: src.branchId,
        supplierName: src.supplierName,
        notes: `Duplicated from ${src.refId}. ${src.notes}`.trim(),
        stockStatus: 'in_stock',
      })
    },

    bulkImportEquipment: (rows) => {
      const db = get().db
      if (!ROLES[db.activeRole].permissions.equipment.create) {
        return { ok: false, error: 'Current demo role cannot import equipment.' }
      }
      let added = 0
      let skipped = 0
      const existingSerials = new Set(db.equipment.map((e) => e.serialNumber.toLowerCase()))
      const existingRefs = db.equipment.map((e) => e.refId)
      const newRecords: EquipmentSerial[] = []
      const newModels = [...db.models]

      for (const row of rows) {
        const sn = row.serialNumber?.trim()
        if (!sn || existingSerials.has(sn.toLowerCase())) {
          skipped += 1
          continue
        }
        let model = newModels.find((m) => m.modelCode.toLowerCase() === row.modelCode.toLowerCase())
        if (!model) {
          model = {
            id: makeId('mod'),
            modelCode: row.modelCode.trim(),
            modelName: `${row.manufacturerLabel} ${row.modelCode}`.trim(),
            deviceTypeLabel: row.deviceTypeLabel || 'Patient Monitor',
            manufacturerLabel: row.manufacturerLabel || 'Unknown',
            capacityValue: Math.max(0, Number(row.capacityValue) || 1),
            capacityUnit: row.capacityUnit || 'unit',
            defaultWarrantyMonths: Math.max(0, Number(row.warrantyMonths) || 12),
            defaultPrice: Math.max(0, Number(row.price) || 0),
            specSummary: 'Added via CSV import (DEMO).',
          }
          newModels.push(model)
        }
        const branch = db.branches.find((b) => b.code.toLowerCase() === row.branchCode?.toLowerCase()) ?? db.branches[0]
        const refId = nextRefNumber(db.settings.numbering.equipmentPrefix, existingRefs)
        existingRefs.push(refId)
        existingSerials.add(sn.toLowerCase())
        const ts = nowISO()
        newRecords.push({
          id: makeId('eq'),
          refId,
          modelId: model.id,
          modelCode: model.modelCode,
          deviceTypeLabel: model.deviceTypeLabel,
          manufacturerLabel: model.manufacturerLabel,
          serialNumber: sn,
          capacityValue: Math.max(0, Number(row.capacityValue) || model.capacityValue),
          capacityUnit: row.capacityUnit || model.capacityUnit,
          purchaseDate: row.purchaseDate || todayISO(),
          warrantyMonths: Math.max(0, Number(row.warrantyMonths) || model.defaultWarrantyMonths),
          price: roundCurrency(Math.max(0, Number(row.price) || model.defaultPrice)),
          stockStatus: 'in_stock',
          branchId: branch.id,
          supplierName: row.supplierName || db.settings.dictionaries.suppliers[0],
          notes: row.notes ?? 'Imported via CSV (DEMO).',
          revisions: [{ version: 1, timestamp: ts, actorRole: db.activeRole, summary: 'CSV bulk import' }],
          createdAt: ts,
          updatedAt: ts,
        })
        added += 1
      }

      if (added > 0) {
        persist(set, {
          ...db,
          models: newModels,
          equipment: [...newRecords, ...db.equipment],
          activityLog: logActivity(db, {
            module: 'equipment',
            entityType: 'EquipmentSerial',
            entityId: 'bulk-import',
            entityRef: `${added} units`,
            action: 'Imported CSV',
            details: `Imported ${added} serial unit(s), skipped ${skipped} duplicate/invalid row(s).`,
            severity: 'success',
          }),
        })
      }
      return { ok: true, data: { added, skipped } }
    },

    addCustomer: (input) => {
      const db = get().db
      if (!input.alias.trim()) return { ok: false, error: 'Institution alias is required.' }
      const refId = nextRefNumber(
        db.settings.numbering.customerPrefix,
        db.customers.map((c) => c.refId),
      )
      const ts = nowISO()
      const cust: CustomerInstitution = {
        ...input,
        id: makeId('cust'),
        refId,
        archived: false,
        createdAt: ts,
        updatedAt: ts,
      }
      persist(set, {
        ...db,
        customers: [cust, ...db.customers],
        activityLog: logActivity(db, {
          module: 'quotations',
          entityType: 'Customer',
          entityId: cust.id,
          entityRef: cust.refId,
          action: 'Created',
          details: `Added institution alias ${cust.alias}.`,
          severity: 'success',
        }),
      })
      return { ok: true, data: cust }
    },

    updateCustomer: (id, patch) => {
      const db = get().db
      persist(set, {
        ...db,
        customers: db.customers.map((c) => (c.id === id ? { ...c, ...patch, updatedAt: nowISO() } : c)),
      })
      return { ok: true }
    },

    addQuotation: (input) => {
      const db = get().db
      if (!ROLES[db.activeRole].permissions.quotations.create) {
        return { ok: false, error: 'Current demo role cannot create quotations.' }
      }
      const customer = db.customers.find((c) => c.id === input.customerId)
      if (!customer) return { ok: false, error: 'Please select a valid customer institution.' }
      if (input.lineItems.length === 0) return { ok: false, error: 'Add at least one equipment line item.' }

      const resolvedItems: QuoteLineItem[] = []
      for (const li of input.lineItems) {
        const model = db.models.find((m) => m.id === li.modelId)
        if (!model) return { ok: false, error: 'Invalid equipment model in line item.' }
        if (li.qty <= 0) return { ok: false, error: 'Line item quantity must be at least 1.' }
        resolvedItems.push({
          id: makeId('ql'),
          modelId: model.id,
          modelCode: model.modelCode,
          deviceTypeLabel: model.deviceTypeLabel,
          qty: Math.floor(li.qty),
          unitPriceSnapshot: roundCurrency(
            li.unitPriceSnapshot !== undefined ? Math.max(0, li.unitPriceSnapshot) : model.defaultPrice,
          ),
          serviceAddOn: li.serviceAddOn || 'None',
          serviceAddOnAmount: roundCurrency(Math.max(0, li.serviceAddOnAmount || 0)),
          allocatedSerialIds: [],
        })
      }

      const taxRate = input.taxRatePercent ?? db.settings.defaultTaxRatePercent
      const totals = calculateQuoteTotals(resolvedItems, taxRate)
      const refId = nextRefNumber(
        db.settings.numbering.quotationPrefix,
        db.quotations.map((q) => q.refId),
      )
      const ts = nowISO()
      const status = input.submitForApproval ? 'pending_approval' : 'draft'
      const quote: Quotation = {
        id: makeId('qt'),
        refId,
        customerId: customer.id,
        institutionAlias: customer.alias,
        siteName: customer.siteName,
        branchId: input.branchId,
        requirementNote: input.requirementNote.trim(),
        lineItems: resolvedItems,
        taxRatePercent: taxRate,
        ...totals,
        validityDate: input.validityDate,
        status,
        archived: false,
        revisions: [
          {
            version: 1,
            timestamp: ts,
            actorRole: db.activeRole,
            summary: input.submitForApproval ? 'Created and submitted for approval' : 'Created draft quotation',
          },
        ],
        createdAt: ts,
        updatedAt: ts,
      }

      persist(set, {
        ...db,
        quotations: [quote, ...db.quotations],
        activityLog: logActivity(db, {
          module: 'quotations',
          entityType: 'Quotation',
          entityId: quote.id,
          entityRef: quote.refId,
          action: input.submitForApproval ? 'Submitted' : 'Created Draft',
          details: `Created quote for ${customer.alias} (${quote.lineItems.length} line item(s)).`,
          severity: 'success',
        }),
      })
      return { ok: true, data: quote }
    },

    updateQuotation: (id, patch) => {
      const db = get().db
      if (!ROLES[db.activeRole].permissions.quotations.edit) {
        return { ok: false, error: 'Current demo role cannot edit quotations.' }
      }
      const q = db.quotations.find((x) => x.id === id)
      if (!q) return { ok: false, error: 'Quotation not found.' }
      if (q.status === 'allocated' || q.status === 'cancelled') {
        return { ok: false, error: 'Cannot edit an allocated or cancelled quotation.' }
      }
      const items = patch.lineItems ?? q.lineItems
      const taxRate = patch.taxRatePercent ?? q.taxRatePercent
      const totals = calculateQuoteTotals(items, taxRate)
      const ts = nowISO()
      const updated: Quotation = {
        ...q,
        ...patch,
        lineItems: items,
        taxRatePercent: taxRate,
        ...totals,
        revisions: [
          ...q.revisions,
          { version: q.revisions.length + 1, timestamp: ts, actorRole: db.activeRole, summary: 'Updated quotation details' },
        ],
        updatedAt: ts,
      }
      persist(set, {
        ...db,
        quotations: db.quotations.map((x) => (x.id === id ? updated : x)),
      })
      return { ok: true }
    },

    submitQuotationForApproval: (id) => {
      const db = get().db
      const q = db.quotations.find((x) => x.id === id)
      if (!q) return { ok: false, error: 'Quotation not found.' }
      if (q.status !== 'draft') return { ok: false, error: 'Only draft quotes can be submitted for approval.' }
      const ts = nowISO()
      persist(set, {
        ...db,
        quotations: db.quotations.map((x) =>
          x.id === id
            ? {
                ...x,
                status: 'pending_approval',
                revisions: [
                  ...x.revisions,
                  { version: x.revisions.length + 1, timestamp: ts, actorRole: db.activeRole, summary: 'Submitted for approval' },
                ],
                updatedAt: ts,
              }
            : x,
        ),
        activityLog: logActivity(db, {
          module: 'quotations',
          entityType: 'Quotation',
          entityId: id,
          entityRef: q.refId,
          action: 'Submitted',
          details: `Submitted ${q.refId} for owner approval.`,
          severity: 'warning',
        }),
      })
      return { ok: true }
    },

    reviewQuotation: (id, decision, note) => {
      const db = get().db
      if (!ROLES[db.activeRole].permissions.quotations.approve) {
        return { ok: false, error: 'Only Supplier Owner role can approve or reject quotations in this demo.' }
      }
      const q = db.quotations.find((x) => x.id === id)
      if (!q) return { ok: false, error: 'Quotation not found.' }
      if (q.status !== 'pending_approval' && q.status !== 'draft') {
        return { ok: false, error: `Cannot review quote in "${q.status}" status.` }
      }
      const ts = nowISO()
      persist(set, {
        ...db,
        quotations: db.quotations.map((x) =>
          x.id === id
            ? {
                ...x,
                status: decision,
                approvalNote: note.trim(),
                approvedByRole: db.activeRole,
                approvedAt: ts,
                revisions: [
                  ...x.revisions,
                  {
                    version: x.revisions.length + 1,
                    timestamp: ts,
                    actorRole: db.activeRole,
                    summary: `${decision === 'approved' ? 'Approved' : 'Rejected'}: ${note.trim() || 'Reviewed'}`,
                  },
                ],
                updatedAt: ts,
              }
            : x,
        ),
        activityLog: logActivity(db, {
          module: 'quotations',
          entityType: 'Quotation',
          entityId: id,
          entityRef: q.refId,
          action: decision === 'approved' ? 'Approved' : 'Rejected',
          details: `${decision === 'approved' ? 'Approved' : 'Rejected'} ${q.refId}. ${note.trim()}`,
          severity: decision === 'approved' ? 'success' : 'danger',
        }),
      })
      return { ok: true }
    },

    allocateSerialsToQuote: (quoteId, serialIds) => {
      const db = get().db
      if (!ROLES[db.activeRole].permissions.quotations.allocate) {
        return { ok: false, error: 'Current demo role cannot allocate serial stock.' }
      }
      const q = db.quotations.find((x) => x.id === quoteId)
      if (!q) return { ok: false, error: 'Quotation not found.' }
      if (q.status !== 'approved') {
        return { ok: false, error: 'Quotation must be approved before allocating serial units.' }
      }
      if (serialIds.length === 0) {
        return { ok: false, error: 'Select at least one in-stock serial unit to allocate.' }
      }
      const uniqueIds = Array.from(new Set(serialIds))
      const selectedUnits = uniqueIds.map((sid) => db.equipment.find((e) => e.id === sid))
      if (selectedUnits.some((u) => !u)) {
        return { ok: false, error: 'One or more selected serial units do not exist.' }
      }
      const unavailable = selectedUnits.filter((u) => u && u.stockStatus !== 'in_stock')
      if (unavailable.length > 0) {
        return {
          ok: false,
          error: `Serial(s) not available in stock: ${unavailable.map((u) => u?.serialNumber).join(', ')}.`,
        }
      }

      const ts = nowISO()
      const updatedLineItems = q.lineItems.map((li) => {
        const matches = selectedUnits
          .filter((u) => u && u.modelId === li.modelId)
          .map((u) => u!.id)
        return { ...li, allocatedSerialIds: matches }
      })

      const nextEquipment = db.equipment.map((eq) => {
        if (!uniqueIds.includes(eq.id)) return eq
        return {
          ...eq,
          stockStatus: 'reserved' as const,
          linkedQuoteId: quoteId,
          revisions: [
            ...eq.revisions,
            {
              version: eq.revisions.length + 1,
              timestamp: ts,
              actorRole: db.activeRole,
              summary: `Reserved for quotation ${q.refId}`,
            },
          ],
          updatedAt: ts,
        }
      })

      const nextQuotations = db.quotations.map((x) =>
        x.id === quoteId
          ? {
              ...x,
              status: 'allocated' as const,
              lineItems: updatedLineItems,
              revisions: [
                ...x.revisions,
                {
                  version: x.revisions.length + 1,
                  timestamp: ts,
                  actorRole: db.activeRole,
                  summary: `Allocated ${uniqueIds.length} serial unit(s)`,
                },
              ],
              updatedAt: ts,
            }
          : x,
      )

      persist(set, {
        ...db,
        equipment: nextEquipment,
        quotations: nextQuotations,
        activityLog: logActivity(db, {
          module: 'quotations',
          entityType: 'Quotation',
          entityId: quoteId,
          entityRef: q.refId,
          action: 'Serials Allocated',
          details: `Reserved ${uniqueIds.length} serial unit(s) atomically for ${q.institutionAlias}.`,
          severity: 'success',
        }),
      })
      return { ok: true }
    },

    cancelQuotation: (id, reason) => {
      const db = get().db
      const q = db.quotations.find((x) => x.id === id)
      if (!q) return { ok: false, error: 'Quotation not found.' }
      const ts = nowISO()
      // Release reserved serials back to in_stock if not yet installed
      const releasedIds: string[] = []
      const nextEquipment = db.equipment.map((eq) => {
        if (eq.linkedQuoteId === id && eq.stockStatus === 'reserved') {
          releasedIds.push(eq.refId)
          return {
            ...eq,
            stockStatus: 'in_stock' as const,
            linkedQuoteId: undefined,
            revisions: [
              ...eq.revisions,
              {
                version: eq.revisions.length + 1,
                timestamp: ts,
                actorRole: db.activeRole,
                summary: `Released from cancelled quote ${q.refId}`,
              },
            ],
            updatedAt: ts,
          }
        }
        return eq
      })
      persist(set, {
        ...db,
        equipment: nextEquipment,
        quotations: db.quotations.map((x) =>
          x.id === id
            ? {
                ...x,
                status: 'cancelled',
                approvalNote: reason || 'Cancelled',
                revisions: [
                  ...x.revisions,
                  {
                    version: x.revisions.length + 1,
                    timestamp: ts,
                    actorRole: db.activeRole,
                    summary: `Cancelled: ${reason || 'No reason given'}`,
                  },
                ],
                updatedAt: ts,
              }
            : x,
        ),
        activityLog: logActivity(db, {
          module: 'quotations',
          entityType: 'Quotation',
          entityId: id,
          entityRef: q.refId,
          action: 'Cancelled',
          details: `Cancelled ${q.refId}. ${releasedIds.length > 0 ? `Released stock: ${releasedIds.join(', ')}.` : ''}`,
          severity: 'warning',
        }),
      })
      return { ok: true }
    },

    archiveQuotation: (id, archive) => {
      const db = get().db
      if (!ROLES[db.activeRole].permissions.quotations.archive) {
        return { ok: false, error: 'Current demo role cannot archive quotations.' }
      }
      persist(set, {
        ...db,
        quotations: db.quotations.map((q) => (q.id === id ? { ...q, archived: archive, updatedAt: nowISO() } : q)),
      })
      return { ok: true }
    },

    scheduleInstallation: (input) => {
      const db = get().db
      if (!ROLES[db.activeRole].permissions.installations.create) {
        return { ok: false, error: 'Current demo role cannot schedule installations.' }
      }
      const q = db.quotations.find((x) => x.id === input.quoteId)
      if (!q) return { ok: false, error: 'Linked quotation not found.' }
      if (input.serialIds.length === 0) return { ok: false, error: 'Select at least one serial unit.' }

      const refId = nextRefNumber(
        db.settings.numbering.installationPrefix,
        db.installations.map((i) => i.refId),
      )
      const ts = nowISO()
      const checklist: HandoverChecklistItem[] = db.settings.dictionaries.checklistTemplates.map(
        (label, idx) => ({
          id: makeId(`chk-${idx}`),
          label,
          checked: false,
        }),
      )
      const inst: Installation = {
        id: makeId('inst'),
        refId,
        quoteId: q.id,
        quoteRef: q.refId,
        customerId: q.customerId,
        institutionAlias: q.institutionAlias,
        siteName: q.siteName,
        branchId: q.branchId,
        serialIds: input.serialIds,
        appointmentDate: input.appointmentDate,
        appointmentTime: input.appointmentTime,
        installerName: input.installerName,
        checklist,
        installationNote: input.installationNote?.trim() ?? '',
        status: 'scheduled',
        archived: false,
        revisions: [
          {
            version: 1,
            timestamp: ts,
            actorRole: db.activeRole,
            summary: `Scheduled appointment for ${input.appointmentDate} at ${input.appointmentTime}`,
          },
        ],
        createdAt: ts,
        updatedAt: ts,
      }

      persist(set, {
        ...db,
        installations: [inst, ...db.installations],
        quotations: db.quotations.map((x) =>
          x.id === q.id ? { ...x, linkedInstallationId: inst.id, updatedAt: ts } : x,
        ),
        equipment: db.equipment.map((eq) =>
          input.serialIds.includes(eq.id) ? { ...eq, linkedInstallationId: inst.id, updatedAt: ts } : eq,
        ),
        activityLog: logActivity(db, {
          module: 'installations',
          entityType: 'Installation',
          entityId: inst.id,
          entityRef: inst.refId,
          action: 'Scheduled',
          details: `Booked installation for ${q.institutionAlias} on ${input.appointmentDate}.`,
          severity: 'success',
        }),
      })
      return { ok: true, data: inst }
    },

    updateInstallation: (id, patch) => {
      const db = get().db
      if (!ROLES[db.activeRole].permissions.installations.edit) {
        return { ok: false, error: 'Current demo role cannot edit installations.' }
      }
      const existing = db.installations.find((i) => i.id === id)
      if (!existing) return { ok: false, error: 'Installation record not found.' }
      const ts = nowISO()
      persist(set, {
        ...db,
        installations: db.installations.map((i) =>
          i.id === id
            ? {
                ...i,
                ...patch,
                revisions: [
                  ...i.revisions,
                  { version: i.revisions.length + 1, timestamp: ts, actorRole: db.activeRole, summary: 'Updated installation details' },
                ],
                updatedAt: ts,
              }
            : i,
        ),
      })
      return { ok: true }
    },

    toggleChecklistItem: (installationId, itemId, note) => {
      const db = get().db
      const inst = db.installations.find((i) => i.id === installationId)
      if (!inst) return { ok: false, error: 'Installation not found.' }
      const ts = nowISO()
      const checklist = inst.checklist.map((item) =>
        item.id === itemId
          ? {
              ...item,
              checked: !item.checked,
              checkedAt: !item.checked ? ts : undefined,
              note: note !== undefined ? note : item.note,
            }
          : item,
      )
      persist(set, {
        ...db,
        installations: db.installations.map((i) =>
          i.id === installationId ? { ...i, checklist, updatedAt: ts } : i,
        ),
      })
      return { ok: true }
    },

    completeHandover: (installationId, handoverDate, note) => {
      const db = get().db
      if (!ROLES[db.activeRole].permissions.installations.complete) {
        return { ok: false, error: 'Current demo role cannot complete installation handovers.' }
      }
      const inst = db.installations.find((i) => i.id === installationId)
      if (!inst) return { ok: false, error: 'Installation not found.' }
      if (inst.status === 'completed') {
        return { ok: false, error: 'Handover is already completed.' }
      }
      const ts = nowISO()
      const existingAssetRefs = db.assets.map((a) => a.refId)
      const newAssets: AssetWarrantyRecord[] = []
      const eqAssetMap = new Map<string, string>()

      for (const sid of inst.serialIds) {
        const eq = db.equipment.find((e) => e.id === sid)
        if (!eq) continue
        // Skip if an asset already exists for this serial record
        const existing = db.assets.find((a) => a.serialRecordId === sid && !a.archived)
        if (existing) {
          eqAssetMap.set(sid, existing.id)
          continue
        }
        const refId = nextRefNumber(db.settings.numbering.assetPrefix, existingAssetRefs)
        existingAssetRefs.push(refId)
        const warrantyEnd = format(
          addMonths(new Date(`${handoverDate}T00:00:00`), Math.max(1, eq.warrantyMonths || db.settings.defaultWarrantyMonths)),
          'yyyy-MM-dd',
        )
        const asset: AssetWarrantyRecord = {
          id: makeId('ast'),
          refId,
          customerAssetId: `${inst.institutionAlias.slice(0, 3).toUpperCase()}-${eq.modelCode}-${refId.slice(-3)}`,
          serialRecordId: eq.id,
          serialNumber: eq.serialNumber,
          modelCode: eq.modelCode,
          deviceTypeLabel: eq.deviceTypeLabel,
          customerId: inst.customerId,
          institutionAlias: inst.institutionAlias,
          installedSite: inst.siteName,
          branchId: inst.branchId,
          installationId: inst.id,
          installationRef: inst.refId,
          warrantyStart: handoverDate,
          warrantyEnd,
          supplierLabel: eq.supplierName,
          documentationNote: note?.trim() || `Auto-registered on handover ${inst.refId}.`,
          serviceIntervalMonths: db.settings.defaultServiceIntervalMonths,
          lastServiceDate: handoverDate,
          status: 'active',
          archived: false,
          createdAt: ts,
          updatedAt: ts,
        }
        newAssets.push(asset)
        eqAssetMap.set(sid, asset.id)
      }

      persist(set, {
        ...db,
        installations: db.installations.map((i) =>
          i.id === installationId
            ? {
                ...i,
                status: 'completed',
                handoverDate,
                installationNote: note?.trim() ? `${i.installationNote}\n${note.trim()}`.trim() : i.installationNote,
                revisions: [
                  ...i.revisions,
                  {
                    version: i.revisions.length + 1,
                    timestamp: ts,
                    actorRole: db.activeRole,
                    summary: `Handover completed; ${newAssets.length} asset warranty record(s) created`,
                  },
                ],
                updatedAt: ts,
              }
            : i,
        ),
        equipment: db.equipment.map((eq) =>
          inst.serialIds.includes(eq.id)
            ? {
                ...eq,
                stockStatus: 'installed',
                linkedAssetId: eqAssetMap.get(eq.id) ?? eq.linkedAssetId,
                revisions: [
                  ...eq.revisions,
                  {
                    version: eq.revisions.length + 1,
                    timestamp: ts,
                    actorRole: db.activeRole,
                    summary: `Handed over & installed via ${inst.refId}`,
                  },
                ],
                updatedAt: ts,
              }
            : eq,
        ),
        assets: [...newAssets, ...db.assets],
        activityLog: logActivity(db, {
          module: 'installations',
          entityType: 'Installation',
          entityId: inst.id,
          entityRef: inst.refId,
          action: 'Handover Completed',
          details: `Marked ${inst.refId} completed; registered ${newAssets.length} warranty asset(s).`,
          severity: 'success',
        }),
      })
      return { ok: true, data: { assetsCreated: newAssets.length } }
    },

    archiveInstallation: (id, archive) => {
      const db = get().db
      if (!ROLES[db.activeRole].permissions.installations.archive) {
        return { ok: false, error: 'Current demo role cannot archive installations.' }
      }
      persist(set, {
        ...db,
        installations: db.installations.map((i) =>
          i.id === id ? { ...i, archived: archive, updatedAt: nowISO() } : i,
        ),
      })
      return { ok: true }
    },

    addAssetManual: (input) => {
      const db = get().db
      const eq = db.equipment.find((e) => e.id === input.serialRecordId)
      const cust = db.customers.find((c) => c.id === input.customerId)
      if (!eq || !cust) return { ok: false, error: 'Select a valid serial unit and customer.' }
      const refId = nextRefNumber(
        db.settings.numbering.assetPrefix,
        db.assets.map((a) => a.refId),
      )
      const ts = nowISO()
      const asset: AssetWarrantyRecord = {
        id: makeId('ast'),
        refId,
        customerAssetId: input.customerAssetId.trim() || refId,
        serialRecordId: eq.id,
        serialNumber: eq.serialNumber,
        modelCode: eq.modelCode,
        deviceTypeLabel: eq.deviceTypeLabel,
        customerId: cust.id,
        institutionAlias: cust.alias,
        installedSite: input.installedSite.trim() || cust.siteName,
        branchId: input.branchId,
        warrantyStart: input.warrantyStart,
        warrantyEnd: input.warrantyEnd,
        supplierLabel: input.supplierLabel,
        documentationNote: input.documentationNote?.trim() ?? '',
        serviceIntervalMonths: Math.max(1, input.serviceIntervalMonths || 6),
        status: 'active',
        archived: false,
        createdAt: ts,
        updatedAt: ts,
      }
      persist(set, {
        ...db,
        assets: [asset, ...db.assets],
        equipment: db.equipment.map((e) =>
          e.id === eq.id ? { ...e, linkedAssetId: asset.id, updatedAt: ts } : e,
        ),
        activityLog: logActivity(db, {
          module: 'assets',
          entityType: 'AssetWarranty',
          entityId: asset.id,
          entityRef: asset.refId,
          action: 'Created',
          details: `Registered warranty asset ${asset.refId} for ${asset.serialNumber}.`,
          severity: 'success',
        }),
      })
      return { ok: true, data: asset }
    },

    updateAsset: (id, patch) => {
      const db = get().db
      if (!ROLES[db.activeRole].permissions.assets.edit) {
        return { ok: false, error: 'Current demo role cannot edit asset records.' }
      }
      persist(set, {
        ...db,
        assets: db.assets.map((a) => (a.id === id ? { ...a, ...patch, updatedAt: nowISO() } : a)),
      })
      return { ok: true }
    },

    archiveAsset: (id, archive) => {
      const db = get().db
      persist(set, {
        ...db,
        assets: db.assets.map((a) =>
          a.id === id ? { ...a, archived: archive, status: archive ? 'decommissioned' : 'active', updatedAt: nowISO() } : a,
        ),
      })
      return { ok: true }
    },

    addAMCContract: (input) => {
      const db = get().db
      const asset = db.assets.find((a) => a.id === input.assetId)
      if (!asset) return { ok: false, error: 'Select a valid registered asset.' }
      if (input.endDate <= input.startDate) {
        return { ok: false, error: 'Contract end date must be after start date.' }
      }
      const refId = nextRefNumber(
        db.settings.numbering.amcPrefix,
        db.amcContracts.map((c) => c.refId),
      )
      const ts = nowISO()
      const contract: AMCContract = {
        id: makeId('amc'),
        refId,
        assetId: asset.id,
        assetRef: asset.refId,
        serialNumber: asset.serialNumber,
        institutionAlias: asset.institutionAlias,
        contractPlan: input.contractPlan,
        coverageNote: input.coverageNote.trim(),
        startDate: input.startDate,
        endDate: input.endDate,
        renewalValue: roundCurrency(Math.max(0, input.renewalValue)),
        status: 'active',
        archived: false,
        createdAt: ts,
        updatedAt: ts,
      }
      persist(set, {
        ...db,
        amcContracts: [contract, ...db.amcContracts],
        activityLog: logActivity(db, {
          module: 'service',
          entityType: 'AMCContract',
          entityId: contract.id,
          entityRef: contract.refId,
          action: 'Created',
          details: `Created ${contract.contractPlan} for ${asset.serialNumber}.`,
          severity: 'success',
        }),
      })
      return { ok: true, data: contract }
    },

    renewAMCContract: (id, newStartDate, newEndDate, renewalValue) => {
      const db = get().db
      const old = db.amcContracts.find((c) => c.id === id)
      if (!old) return { ok: false, error: 'AMC contract not found.' }
      const result = get().addAMCContract({
        assetId: old.assetId,
        contractPlan: old.contractPlan,
        coverageNote: `Renewed from ${old.refId}. ${old.coverageNote}`,
        startDate: newStartDate,
        endDate: newEndDate,
        renewalValue,
      })
      if (result.ok) {
        const latestDb = get().db
        persist(set, {
          ...latestDb,
          amcContracts: latestDb.amcContracts.map((c) =>
            c.id === id ? { ...c, status: 'renewed', updatedAt: nowISO() } : c,
          ),
        })
      }
      return result
    },

    updateAMCStatus: (id, status) => {
      const db = get().db
      persist(set, {
        ...db,
        amcContracts: db.amcContracts.map((c) => (c.id === id ? { ...c, status, updatedAt: nowISO() } : c)),
      })
      return { ok: true }
    },

    addServiceTicket: (input) => {
      const db = get().db
      if (!ROLES[db.activeRole].permissions.service.create) {
        return { ok: false, error: 'Current demo role cannot create service tickets.' }
      }
      const asset = db.assets.find((a) => a.id === input.assetId)
      if (!asset) return { ok: false, error: 'Select a valid registered asset.' }
      const amc = input.amcContractId ? db.amcContracts.find((c) => c.id === input.amcContractId) : undefined
      const refId = nextRefNumber(
        db.settings.numbering.ticketPrefix,
        db.serviceTickets.map((t) => t.refId),
      )
      const ts = nowISO()
      const ticket: ServiceTicket = {
        id: makeId('tkt'),
        refId,
        assetId: asset.id,
        assetRef: asset.refId,
        serialNumber: asset.serialNumber,
        institutionAlias: asset.institutionAlias,
        installedSite: asset.installedSite,
        amcContractId: amc?.id,
        amcRef: amc?.refId,
        assignedTechnician: input.assignedTechnician,
        visitDate: input.visitDate,
        priority: input.priority,
        issueNote: input.issueNote.trim(),
        observationNote: input.observationNote?.trim() ?? '',
        serviceFee: roundCurrency(Math.max(0, input.serviceFee || 0)),
        status: 'scheduled',
        archived: false,
        revisions: [{ version: 1, timestamp: ts, actorRole: db.activeRole, summary: 'Service ticket created' }],
        createdAt: ts,
        updatedAt: ts,
      }
      persist(set, {
        ...db,
        serviceTickets: [ticket, ...db.serviceTickets],
        activityLog: logActivity(db, {
          module: 'service',
          entityType: 'ServiceTicket',
          entityId: ticket.id,
          entityRef: ticket.refId,
          action: 'Created',
          details: `Scheduled service visit for ${asset.serialNumber} on ${input.visitDate}.`,
          severity: 'success',
        }),
      })
      return { ok: true, data: ticket }
    },

    updateServiceTicket: (id, patch) => {
      const db = get().db
      if (!ROLES[db.activeRole].permissions.service.edit) {
        return { ok: false, error: 'Current demo role cannot update service tickets.' }
      }
      const existing = db.serviceTickets.find((t) => t.id === id)
      if (!existing) return { ok: false, error: 'Ticket not found.' }
      const ts = nowISO()
      persist(set, {
        ...db,
        serviceTickets: db.serviceTickets.map((t) =>
          t.id === id
            ? {
                ...t,
                ...patch,
                revisions: [
                  ...t.revisions,
                  { version: t.revisions.length + 1, timestamp: ts, actorRole: db.activeRole, summary: `Updated status/notes (${patch.status ?? t.status})` },
                ],
                updatedAt: ts,
              }
            : t,
        ),
      })
      return { ok: true }
    },

    completeServiceTicket: (id, observationNote, completedDate) => {
      const db = get().db
      if (!ROLES[db.activeRole].permissions.service.complete) {
        return { ok: false, error: 'Current demo role cannot complete service tickets.' }
      }
      const tkt = db.serviceTickets.find((t) => t.id === id)
      if (!tkt) return { ok: false, error: 'Ticket not found.' }
      const ts = nowISO()
      persist(set, {
        ...db,
        serviceTickets: db.serviceTickets.map((t) =>
          t.id === id
            ? {
                ...t,
                status: 'completed',
                observationNote: observationNote.trim() || t.observationNote,
                completedDate,
                revisions: [
                  ...t.revisions,
                  { version: t.revisions.length + 1, timestamp: ts, actorRole: db.activeRole, summary: 'Visit completed with recorded observation' },
                ],
                updatedAt: ts,
              }
            : t,
        ),
        assets: db.assets.map((a) =>
          a.id === tkt.assetId
            ? { ...a, lastServiceDate: completedDate, status: a.status === 'under_service' ? 'active' : a.status, updatedAt: ts }
            : a,
        ),
        activityLog: logActivity(db, {
          module: 'service',
          entityType: 'ServiceTicket',
          entityId: id,
          entityRef: tkt.refId,
          action: 'Completed',
          details: `Completed visit for ${tkt.serialNumber} and updated last service date.`,
          severity: 'success',
        }),
      })
      return { ok: true }
    },

    archiveServiceTicket: (id, archive) => {
      const db = get().db
      persist(set, {
        ...db,
        serviceTickets: db.serviceTickets.map((t) => (t.id === id ? { ...t, archived: archive, updatedAt: nowISO() } : t)),
      })
      return { ok: true }
    },

    createInvoice: (input) => {
      const db = get().db
      if (!ROLES[db.activeRole].permissions.billing.create) {
        return { ok: false, error: 'Current demo role cannot create invoices.' }
      }
      const customer = db.customers.find((c) => c.id === input.customerId)
      if (!customer) return { ok: false, error: 'Select a valid customer.' }
      const refId = nextRefNumber(
        db.settings.numbering.invoicePrefix,
        db.invoices.map((i) => i.refId),
      )
      const seqNum = refId.replace(/\D/g, '').padStart(4, '0')
      const invoiceNumber = `LEO/26-27/${seqNum}`
      const calc = calculateInvoiceTotals({
        equipmentAmount: input.equipmentAmount,
        serviceFee: input.serviceFee,
        warrantyAdjustment: input.warrantyAdjustment,
        taxRatePercent: input.taxRatePercent,
        payments: [],
        currentStatus: input.postImmediately ? 'posted' : 'draft',
        dueDate: input.dueDate,
      })
      const quote = input.quoteId ? db.quotations.find((q) => q.id === input.quoteId) : undefined
      const ts = nowISO()
      const invoice: InvoiceRecord = {
        id: makeId('inv'),
        refId,
        invoiceNumber,
        quoteId: quote?.id,
        quoteRef: quote?.refId,
        installationId: input.installationId,
        serviceTicketId: input.serviceTicketId,
        customerId: customer.id,
        institutionAlias: customer.alias,
        siteName: customer.siteName,
        branchId: quote?.branchId ?? db.branches[0].id,
        equipmentAmount: roundCurrency(Math.max(0, input.equipmentAmount)),
        serviceFee: roundCurrency(Math.max(0, input.serviceFee)),
        warrantyAdjustment: roundCurrency(input.warrantyAdjustment),
        warrantyAdjustmentReason: input.warrantyAdjustmentReason.trim(),
        taxRatePercent: input.taxRatePercent,
        taxAmount: calc.taxAmount,
        totalAmount: calc.totalAmount,
        paidAmount: 0,
        balanceAmount: calc.balanceAmount,
        issueDate: input.issueDate,
        dueDate: input.dueDate,
        status: calc.derivedStatus,
        payments: [],
        notes: input.notes?.trim() ?? '',
        archived: false,
        revisions: [{ version: 1, timestamp: ts, actorRole: db.activeRole, summary: input.postImmediately ? 'Invoice posted' : 'Draft invoice created' }],
        createdAt: ts,
        updatedAt: ts,
      }
      persist(set, {
        ...db,
        invoices: [invoice, ...db.invoices],
        quotations: quote
          ? db.quotations.map((q) => (q.id === quote.id ? { ...q, linkedInvoiceId: invoice.id, updatedAt: ts } : q))
          : db.quotations,
        activityLog: logActivity(db, {
          module: 'billing',
          entityType: 'Invoice',
          entityId: invoice.id,
          entityRef: invoice.refId,
          action: input.postImmediately ? 'Posted' : 'Created Draft',
          details: `Created ${invoice.invoiceNumber} for ${customer.alias}.`,
          severity: 'success',
        }),
      })
      return { ok: true, data: invoice }
    },

    postInvoice: (id) => {
      const db = get().db
      if (!ROLES[db.activeRole].permissions.billing.post) {
        return { ok: false, error: 'Current demo role cannot post invoices.' }
      }
      const inv = db.invoices.find((x) => x.id === id)
      if (!inv) return { ok: false, error: 'Invoice not found.' }
      if (inv.status !== 'draft') return { ok: false, error: 'Only draft invoices can be posted.' }
      const calc = calculateInvoiceTotals({
        equipmentAmount: inv.equipmentAmount,
        serviceFee: inv.serviceFee,
        warrantyAdjustment: inv.warrantyAdjustment,
        taxRatePercent: inv.taxRatePercent,
        payments: inv.payments,
        currentStatus: 'posted',
        dueDate: inv.dueDate,
      })
      const ts = nowISO()
      persist(set, {
        ...db,
        invoices: db.invoices.map((x) =>
          x.id === id
            ? {
                ...x,
                status: calc.derivedStatus,
                revisions: [...x.revisions, { version: x.revisions.length + 1, timestamp: ts, actorRole: db.activeRole, summary: 'Posted invoice to ledger' }],
                updatedAt: ts,
              }
            : x,
        ),
        activityLog: logActivity(db, {
          module: 'billing',
          entityType: 'Invoice',
          entityId: id,
          entityRef: inv.refId,
          action: 'Posted',
          details: `Posted ${inv.invoiceNumber} to customer ledger.`,
          severity: 'success',
        }),
      })
      return { ok: true }
    },

    recordPayment: (invoiceId, payment) => {
      const db = get().db
      if (!ROLES[db.activeRole].permissions.billing.payment) {
        return { ok: false, error: 'Current demo role cannot record demo payments.' }
      }
      const inv = db.invoices.find((x) => x.id === invoiceId)
      if (!inv) return { ok: false, error: 'Invoice not found.' }
      if (inv.status === 'draft' || inv.status === 'voided' || inv.status === 'reversed') {
        return { ok: false, error: `Cannot record payment against a "${inv.status}" invoice.` }
      }
      if (payment.amount <= 0) return { ok: false, error: 'Payment amount must be greater than zero.' }
      if (roundCurrency(payment.amount) > roundCurrency(inv.balanceAmount + 0.01)) {
        return { ok: false, error: 'Payment cannot exceed the outstanding balance.' }
      }

      const newEntry: PaymentEntry = {
        ...payment,
        id: makeId('pay'),
        amount: roundCurrency(payment.amount),
        recordedByRole: db.activeRole,
      }
      const nextPayments = [...inv.payments, newEntry]
      const calc = calculateInvoiceTotals({
        equipmentAmount: inv.equipmentAmount,
        serviceFee: inv.serviceFee,
        warrantyAdjustment: inv.warrantyAdjustment,
        taxRatePercent: inv.taxRatePercent,
        payments: nextPayments,
        currentStatus: inv.status,
        dueDate: inv.dueDate,
      })
      const ts = nowISO()
      persist(set, {
        ...db,
        invoices: db.invoices.map((x) =>
          x.id === invoiceId
            ? {
                ...x,
                payments: nextPayments,
                paidAmount: calc.paidAmount,
                balanceAmount: calc.balanceAmount,
                status: calc.derivedStatus,
                revisions: [
                  ...x.revisions,
                  {
                    version: x.revisions.length + 1,
                    timestamp: ts,
                    actorRole: db.activeRole,
                    summary: `Recorded demo payment of ₹${newEntry.amount.toLocaleString('en-IN')}`,
                  },
                ],
                updatedAt: ts,
              }
            : x,
        ),
        activityLog: logActivity(db, {
          module: 'billing',
          entityType: 'Invoice',
          entityId: invoiceId,
          entityRef: inv.refId,
          action: 'Payment Recorded (Demo)',
          details: `Recorded ₹${newEntry.amount.toLocaleString('en-IN')} via ${newEntry.method} (${newEntry.referenceNote}).`,
          severity: 'success',
        }),
      })
      return { ok: true }
    },

    reverseOrVoidInvoice: (invoiceId, action, reason) => {
      const db = get().db
      if (!ROLES[db.activeRole].permissions.billing.reverse) {
        return { ok: false, error: 'Current demo role cannot void or reverse invoices.' }
      }
      const inv = db.invoices.find((x) => x.id === invoiceId)
      if (!inv) return { ok: false, error: 'Invoice not found.' }
      if (!reason.trim()) return { ok: false, error: 'A reason is required for reversal or voiding.' }
      const ts = nowISO()
      persist(set, {
        ...db,
        invoices: db.invoices.map((x) =>
          x.id === invoiceId
            ? {
                ...x,
                status: action,
                balanceAmount: 0,
                reversalReason: reason.trim(),
                reversedAt: ts,
                revisions: [
                  ...x.revisions,
                  { version: x.revisions.length + 1, timestamp: ts, actorRole: db.activeRole, summary: `${action === 'voided' ? 'Voided' : 'Reversed'}: ${reason.trim()}` },
                ],
                updatedAt: ts,
              }
            : x,
        ),
        activityLog: logActivity(db, {
          module: 'billing',
          entityType: 'Invoice',
          entityId: invoiceId,
          entityRef: inv.refId,
          action: action === 'voided' ? 'Voided' : 'Reversed',
          details: `${inv.invoiceNumber} marked ${action}: ${reason.trim()}`,
          severity: 'danger',
        }),
      })
      return { ok: true }
    },

    addSupplierPO: (input) => {
      const db = get().db
      const model = db.models.find((m) => m.id === input.modelId)
      if (!model) return { ok: false, error: 'Select a valid equipment model.' }
      if (input.qty <= 0 || input.unitCost < 0) return { ok: false, error: 'Quantity must be positive and unit cost non-negative.' }
      const refId = nextRefNumber(
        db.settings.numbering.poPrefix,
        db.supplierPOs.map((p) => p.refId),
      )
      const seqNum = refId.replace(/\D/g, '').padStart(3, '0')
      const ts = nowISO()
      const po: SupplierPO = {
        id: makeId('po'),
        refId,
        poNumber: `SUP/26-27/${seqNum}`,
        supplierName: input.supplierName,
        branchId: input.branchId,
        orderDate: input.orderDate,
        expectedDate: input.expectedDate,
        modelId: model.id,
        modelCode: model.modelCode,
        deviceTypeLabel: model.deviceTypeLabel,
        qty: Math.floor(input.qty),
        unitCost: roundCurrency(input.unitCost),
        totalCost: roundCurrency(Math.floor(input.qty) * input.unitCost),
        status: 'ordered',
        notes: input.notes?.trim() ?? '',
        archived: false,
        createdAt: ts,
        updatedAt: ts,
      }
      persist(set, {
        ...db,
        supplierPOs: [po, ...db.supplierPOs],
        activityLog: logActivity(db, {
          module: 'billing',
          entityType: 'SupplierPO',
          entityId: po.id,
          entityRef: po.refId,
          action: 'Ordered',
          details: `Placed PO for ${po.qty}x ${po.modelCode} with ${po.supplierName}.`,
          severity: 'info',
        }),
      })
      return { ok: true, data: po }
    },

    receiveSupplierPO: (poId, receiptRef, createSerials) => {
      const db = get().db
      const po = db.supplierPOs.find((p) => p.id === poId)
      if (!po) return { ok: false, error: 'Supplier PO not found.' }
      if (po.status === 'received') return { ok: false, error: 'PO is already received.' }
      const model = db.models.find((m) => m.id === po.modelId)
      const ts = nowISO()
      const newEq: EquipmentSerial[] = []

      if (createSerials && model) {
        const existingRefs = db.equipment.map((e) => e.refId)
        for (let i = 0; i < po.qty; i += 1) {
          const refId = nextRefNumber(db.settings.numbering.equipmentPrefix, existingRefs)
          existingRefs.push(refId)
          newEq.push({
            id: makeId('eq'),
            refId,
            modelId: model.id,
            modelCode: model.modelCode,
            deviceTypeLabel: model.deviceTypeLabel,
            manufacturerLabel: model.manufacturerLabel,
            serialNumber: `${model.modelCode}-RCV-${po.refId.slice(-4)}-${String(i + 1).padStart(2, '0')}`,
            capacityValue: model.capacityValue,
            capacityUnit: model.capacityUnit,
            purchaseDate: todayISO(),
            warrantyMonths: model.defaultWarrantyMonths,
            price: model.defaultPrice,
            stockStatus: 'in_stock',
            branchId: po.branchId,
            supplierName: po.supplierName,
            poRefId: po.refId,
            notes: `Auto-generated from receipt ${receiptRef} (${po.poNumber}).`,
            revisions: [{ version: 1, timestamp: ts, actorRole: db.activeRole, summary: `Received via ${po.refId}` }],
            createdAt: ts,
            updatedAt: ts,
          })
        }
      }

      persist(set, {
        ...db,
        supplierPOs: db.supplierPOs.map((p) =>
          p.id === poId ? { ...p, status: 'received', receiptRef: receiptRef.trim(), receivedDate: todayISO(), updatedAt: ts } : p,
        ),
        equipment: [...newEq, ...db.equipment],
        activityLog: logActivity(db, {
          module: 'billing',
          entityType: 'SupplierPO',
          entityId: poId,
          entityRef: po.refId,
          action: 'Received',
          details: `Received ${po.poNumber} (${receiptRef}).${newEq.length > 0 ? ` Added ${newEq.length} serial unit(s) to stock.` : ''}`,
          severity: 'success',
        }),
      })
      return { ok: true, data: { serialsCreated: newEq.length } }
    },

    updateSettings: (patch) => {
      const db = get().db
      if (!ROLES[db.activeRole].permissions.settings.edit) {
        return { ok: false, error: 'Only Supplier Owner role can modify settings.' }
      }
      persist(set, {
        ...db,
        settings: { ...db.settings, ...patch },
        activityLog: logActivity(db, {
          module: 'settings',
          entityType: 'Settings',
          entityId: 'global',
          entityRef: 'Settings',
          action: 'Updated',
          details: 'Updated business configuration preferences.',
          severity: 'info',
        }),
      })
      return { ok: true }
    },

    addBranch: (branch) => {
      const db = get().db
      const newBranch: Branch = { ...branch, id: makeId('br') }
      persist(set, {
        ...db,
        branches: [...db.branches, newBranch],
      })
      return { ok: true }
    },

    restoreBackup: (json) => {
      const check = validateDatabaseBackup(json)
      if (!check.valid) {
        return { ok: false, error: `Invalid backup: ${check.errors.slice(0, 3).join(' ')}` }
      }
      const nextDb = json as AppDatabase
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', nextDb.settings.theme === 'dark')
      }
      persist(set, nextDb)
      return { ok: true }
    },

    resetDemoData: () => {
      const seed = createSeedDatabase()
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', seed.settings.theme === 'dark')
      }
      persist(set, seed)
      get().pushToast({
        title: 'Demo data reset',
        description: 'All synthetic records restored to initial defaults.',
        type: 'warning',
      })
    },
  }
})
