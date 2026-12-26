export const SCHEMA_VERSION = 1

export type RoleId = 'owner' | 'sales' | 'installer' | 'technician' | 'accounts'

export interface RoleDefinition {
  id: RoleId
  label: string
  description: string
  avatarInitials: string
  permissions: {
    equipment: { view: boolean; create: boolean; edit: boolean; archive: boolean }
    quotations: { view: boolean; create: boolean; edit: boolean; approve: boolean; allocate: boolean; archive: boolean }
    installations: { view: boolean; create: boolean; edit: boolean; complete: boolean; archive: boolean }
    assets: { view: boolean; create: boolean; edit: boolean; archive: boolean }
    service: { view: boolean; create: boolean; edit: boolean; complete: boolean; archive: boolean }
    billing: { view: boolean; create: boolean; edit: boolean; post: boolean; payment: boolean; reverse: boolean; archive: boolean }
    reports: { view: boolean; export: boolean }
    settings: { view: boolean; edit: boolean; reset: boolean }
  }
}

export type StockStatus =
  | 'in_stock'
  | 'reserved'
  | 'installed'
  | 'under_service'
  | 'archived'

export type QuoteStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'allocated'
  | 'rejected'
  | 'expired'
  | 'cancelled'

export type InstallationStatus =
  | 'scheduled'
  | 'in_progress'
  | 'handover_pending'
  | 'completed'
  | 'rescheduled'
  | 'cancelled'

export type AssetStatus =
  | 'active'
  | 'expiring_soon'
  | 'expired'
  | 'under_service'
  | 'decommissioned'

export type AMCStatus = 'active' | 'expiring_soon' | 'expired' | 'renewed' | 'cancelled'

export type TicketStatus =
  | 'open'
  | 'scheduled'
  | 'in_progress'
  | 'completed'
  | 'on_hold'
  | 'cancelled'

export type TicketPriority = 'low' | 'medium' | 'high' | 'urgent'

export type InvoiceStatus =
  | 'draft'
  | 'posted'
  | 'partially_paid'
  | 'paid'
  | 'overdue'
  | 'voided'
  | 'reversed'

export type POStatus = 'draft' | 'ordered' | 'received' | 'cancelled'

export interface RevisionEntry {
  version: number
  timestamp: string
  actorRole: RoleId
  summary: string
}

export interface ActivityEntry {
  id: string
  timestamp: string
  actorRole: RoleId
  actorName: string
  module: 'equipment' | 'quotations' | 'installations' | 'assets' | 'service' | 'billing' | 'settings' | 'system'
  entityType: string
  entityId: string
  entityRef: string
  action: string
  details: string
  severity?: 'info' | 'success' | 'warning' | 'danger'
}

export interface Branch {
  id: string
  code: string
  name: string
  city: string
  state: string
  address: string
  phone: string
}

export interface CustomerInstitution {
  id: string
  refId: string
  alias: string
  siteName: string
  city: string
  contactPersonAlias: string
  contactPhone: string
  contactEmail: string
  gstinDemo: string
  category: 'Hospital' | 'Clinic' | 'Diagnostic Lab' | 'Social Institution' | 'Nursing Home'
  notes: string
  archived: boolean
  createdAt: string
  updatedAt: string
}

export interface EquipmentModel {
  id: string
  modelCode: string
  modelName: string
  deviceTypeLabel: string
  manufacturerLabel: string
  capacityValue: number
  capacityUnit: string
  defaultWarrantyMonths: number
  defaultPrice: number
  specSummary: string
}

export interface EquipmentSerial {
  id: string
  refId: string
  modelId: string
  modelCode: string
  deviceTypeLabel: string
  manufacturerLabel: string
  serialNumber: string
  capacityValue: number
  capacityUnit: string
  purchaseDate: string
  warrantyMonths: number
  price: number
  stockStatus: StockStatus
  branchId: string
  supplierName: string
  poRefId?: string
  linkedQuoteId?: string
  linkedInstallationId?: string
  linkedAssetId?: string
  notes: string
  revisions: RevisionEntry[]
  createdAt: string
  updatedAt: string
}

export interface QuoteLineItem {
  id: string
  modelId: string
  modelCode: string
  deviceTypeLabel: string
  qty: number
  unitPriceSnapshot: number
  serviceAddOn: string
  serviceAddOnAmount: number
  allocatedSerialIds: string[]
}

export interface Quotation {
  id: string
  refId: string
  customerId: string
  institutionAlias: string
  siteName: string
  branchId: string
  requirementNote: string
  lineItems: QuoteLineItem[]
  taxRatePercent: number
  subtotal: number
  serviceAddOnTotal: number
  taxAmount: number
  quoteTotal: number
  validityDate: string
  status: QuoteStatus
  approvalNote?: string
  approvedByRole?: RoleId
  approvedAt?: string
  linkedInstallationId?: string
  linkedInvoiceId?: string
  archived: boolean
  revisions: RevisionEntry[]
  createdAt: string
  updatedAt: string
}

export interface HandoverChecklistItem {
  id: string
  label: string
  checked: boolean
  checkedAt?: string
  note?: string
}

export interface Installation {
  id: string
  refId: string
  quoteId: string
  quoteRef: string
  customerId: string
  institutionAlias: string
  siteName: string
  branchId: string
  serialIds: string[]
  appointmentDate: string
  appointmentTime: string
  installerName: string
  checklist: HandoverChecklistItem[]
  installationNote: string
  handoverDate?: string
  status: InstallationStatus
  archived: boolean
  revisions: RevisionEntry[]
  createdAt: string
  updatedAt: string
}

export interface AssetWarrantyRecord {
  id: string
  refId: string
  customerAssetId: string
  serialRecordId: string
  serialNumber: string
  modelCode: string
  deviceTypeLabel: string
  customerId: string
  institutionAlias: string
  installedSite: string
  branchId: string
  installationId?: string
  installationRef?: string
  warrantyStart: string
  warrantyEnd: string
  supplierLabel: string
  documentationNote: string
  serviceIntervalMonths: number
  lastServiceDate?: string
  status: AssetStatus
  archived: boolean
  createdAt: string
  updatedAt: string
}

export interface AMCContract {
  id: string
  refId: string
  assetId: string
  assetRef: string
  serialNumber: string
  institutionAlias: string
  contractPlan: string
  coverageNote: string
  startDate: string
  endDate: string
  renewalValue: number
  status: AMCStatus
  archived: boolean
  createdAt: string
  updatedAt: string
}

export interface ServiceTicket {
  id: string
  refId: string
  assetId: string
  assetRef: string
  serialNumber: string
  institutionAlias: string
  installedSite: string
  amcContractId?: string
  amcRef?: string
  assignedTechnician: string
  visitDate: string
  priority: TicketPriority
  issueNote: string
  observationNote: string
  serviceFee: number
  status: TicketStatus
  completedDate?: string
  archived: boolean
  revisions: RevisionEntry[]
  createdAt: string
  updatedAt: string
}

export interface PaymentEntry {
  id: string
  date: string
  amount: number
  method: 'NEFT (Demo)' | 'Cheque (Demo)' | 'UPI (Demo)' | 'Card (Demo)' | 'Bank Transfer (Demo)'
  referenceNote: string
  recordedByRole: RoleId
}

export interface InvoiceRecord {
  id: string
  refId: string
  invoiceNumber: string
  quoteId?: string
  quoteRef?: string
  installationId?: string
  serviceTicketId?: string
  customerId: string
  institutionAlias: string
  siteName: string
  branchId: string
  equipmentAmount: number
  serviceFee: number
  warrantyAdjustment: number // signed adjustment (negative = credit/reversal, positive = charge)
  warrantyAdjustmentReason: string
  taxRatePercent: number
  taxAmount: number
  totalAmount: number
  paidAmount: number
  balanceAmount: number
  dueDate: string
  issueDate: string
  status: InvoiceStatus
  payments: PaymentEntry[]
  reversalReason?: string
  reversedAt?: string
  notes: string
  archived: boolean
  revisions: RevisionEntry[]
  createdAt: string
  updatedAt: string
}

export interface SupplierPO {
  id: string
  refId: string
  poNumber: string
  supplierName: string
  branchId: string
  orderDate: string
  expectedDate: string
  receivedDate?: string
  modelId: string
  modelCode: string
  deviceTypeLabel: string
  qty: number
  unitCost: number
  totalCost: number
  receiptRef?: string
  status: POStatus
  notes: string
  archived: boolean
  createdAt: string
  updatedAt: string
}

export interface NumberingConfig {
  equipmentPrefix: string
  quotationPrefix: string
  installationPrefix: string
  assetPrefix: string
  amcPrefix: string
  ticketPrefix: string
  invoicePrefix: string
  poPrefix: string
  customerPrefix: string
}

export interface BusinessSettings {
  companyName: string
  productName: string
  tagline: string
  gstinDemo: string
  address: string
  cityState: string
  phone: string
  email: string
  website: string
  currencySymbol: string
  currencyCode: string
  dateFormat: 'dd MMM yyyy' | 'dd/MM/yyyy' | 'yyyy-MM-dd'
  defaultTaxRatePercent: number
  defaultWarrantyMonths: number
  warrantyExpiryWarningDays: number
  defaultServiceIntervalMonths: number
  quoteValidityDays: number
  workingHours: string
  invoiceFooterNote: string
  theme: 'light' | 'dark'
  notificationsEnabled: boolean
  numbering: NumberingConfig
  dictionaries: {
    deviceTypes: string[]
    manufacturers: string[]
    contractPlans: string[]
    technicians: string[]
    installers: string[]
    checklistTemplates: string[]
    suppliers: string[]
    serviceAddOns: Array<{ label: string; defaultFee: number }>
  }
}

export interface AppDatabase {
  schemaVersion: number
  activeRole: RoleId
  branches: Branch[]
  customers: CustomerInstitution[]
  models: EquipmentModel[]
  equipment: EquipmentSerial[]
  quotations: Quotation[]
  installations: Installation[]
  assets: AssetWarrantyRecord[]
  amcContracts: AMCContract[]
  serviceTickets: ServiceTicket[]
  invoices: InvoiceRecord[]
  supplierPOs: SupplierPO[]
  activityLog: ActivityEntry[]
  settings: BusinessSettings
  lastSavedAt: string
}
