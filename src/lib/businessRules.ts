import { differenceInCalendarDays, addMonths, format, parseISO, isValid } from 'date-fns'
import type {
  AMCContract,
  AMCStatus,
  AssetStatus,
  AssetWarrantyRecord,
  InvoiceRecord,
  InvoiceStatus,
  PaymentEntry,
  QuoteLineItem,
} from '@/types/domain'
import { roundCurrency } from './utils'

export function calculateQuoteTotals(lineItems: QuoteLineItem[], taxRatePercent: number) {
  const subtotal = roundCurrency(
    lineItems.reduce((sum, item) => sum + item.qty * item.unitPriceSnapshot, 0),
  )
  const serviceAddOnTotal = roundCurrency(
    lineItems.reduce((sum, item) => sum + item.serviceAddOnAmount, 0),
  )
  const taxable = roundCurrency(subtotal + serviceAddOnTotal)
  const taxAmount = roundCurrency((taxable * Math.max(0, taxRatePercent)) / 100)
  const quoteTotal = roundCurrency(taxable + taxAmount)
  return { subtotal, serviceAddOnTotal, taxAmount, quoteTotal }
}

export function calculateInvoiceTotals(params: {
  equipmentAmount: number
  serviceFee: number
  warrantyAdjustment: number
  taxRatePercent: number
  payments: PaymentEntry[]
  currentStatus: InvoiceStatus
  dueDate: string
  referenceDate?: Date
}) {
  const base = roundCurrency(
    Math.max(0, params.equipmentAmount) +
      Math.max(0, params.serviceFee) +
      params.warrantyAdjustment,
  )
  const taxableBase = Math.max(0, base)
  const taxAmount = roundCurrency((taxableBase * Math.max(0, params.taxRatePercent)) / 100)
  const totalAmount = roundCurrency(taxableBase + taxAmount)
  const paidAmount = roundCurrency(
    params.payments.reduce((sum, p) => sum + Math.max(0, p.amount), 0),
  )
  const balanceAmount = roundCurrency(Math.max(0, totalAmount - paidAmount))

  let derivedStatus: InvoiceStatus = params.currentStatus
  if (params.currentStatus === 'voided' || params.currentStatus === 'reversed') {
    derivedStatus = params.currentStatus
  } else if (params.currentStatus === 'draft') {
    derivedStatus = 'draft'
  } else {
    if (balanceAmount <= 0 && totalAmount > 0) {
      derivedStatus = 'paid'
    } else if (paidAmount > 0 && balanceAmount > 0) {
      derivedStatus = 'partially_paid'
    } else {
      const due = parseISO(`${params.dueDate}T00:00:00`)
      const now = params.referenceDate ?? new Date()
      if (isValid(due) && differenceInCalendarDays(due, now) < 0 && balanceAmount > 0) {
        derivedStatus = 'overdue'
      } else {
        derivedStatus = 'posted'
      }
    }
  }

  return { taxAmount, totalAmount, paidAmount, balanceAmount, derivedStatus }
}

export function getDaysUntil(dateIso: string, fromDate = new Date()): number | null {
  if (!dateIso) return null
  const parsed = parseISO(`${dateIso.slice(0, 10)}T00:00:00`)
  if (!isValid(parsed)) return null
  return differenceInCalendarDays(parsed, fromDate)
}

export function deriveWarrantyStatus(
  asset: Pick<AssetWarrantyRecord, 'warrantyEnd' | 'status'>,
  warningDays = 90,
  fromDate = new Date(),
): AssetStatus {
  if (asset.status === 'decommissioned' || asset.status === 'under_service') {
    return asset.status
  }
  const days = getDaysUntil(asset.warrantyEnd, fromDate)
  if (days === null) return asset.status
  if (days < 0) return 'expired'
  if (days <= warningDays) return 'expiring_soon'
  return 'active'
}

export function getWarrantyProgress(startIso: string, endIso: string, fromDate = new Date()): number {
  const start = parseISO(`${startIso.slice(0, 10)}T00:00:00`)
  const end = parseISO(`${endIso.slice(0, 10)}T00:00:00`)
  if (!isValid(start) || !isValid(end)) return 0
  const total = Math.max(1, differenceInCalendarDays(end, start))
  const elapsed = differenceInCalendarDays(fromDate, start)
  return Math.max(0, Math.min(100, Math.round((elapsed / total) * 100)))
}

export function getNextServiceReminderDate(
  asset: Pick<AssetWarrantyRecord, 'lastServiceDate' | 'warrantyStart' | 'serviceIntervalMonths'>,
): string {
  const baseStr = asset.lastServiceDate || asset.warrantyStart
  const base = parseISO(`${baseStr.slice(0, 10)}T00:00:00`)
  if (!isValid(base)) return ''
  const interval = Math.max(1, asset.serviceIntervalMonths || 6)
  return format(addMonths(base, interval), 'yyyy-MM-dd')
}

export function deriveAMCStatus(
  contract: Pick<AMCContract, 'endDate' | 'status'>,
  warningDays = 60,
  fromDate = new Date(),
): AMCStatus {
  if (contract.status === 'cancelled' || contract.status === 'renewed') {
    return contract.status
  }
  const days = getDaysUntil(contract.endDate, fromDate)
  if (days === null) return contract.status
  if (days < 0) return 'expired'
  if (days <= warningDays) return 'expiring_soon'
  return 'active'
}

export function isInvoiceOutstanding(inv: InvoiceRecord): boolean {
  return (
    !inv.archived &&
    inv.status !== 'draft' &&
    inv.status !== 'voided' &&
    inv.status !== 'reversed' &&
    inv.balanceAmount > 0
  )
}
