import { describe, expect, it } from 'vitest'
import {
  calculateInvoiceTotals,
  calculateQuoteTotals,
  deriveAMCStatus,
  deriveWarrantyStatus,
  getNextServiceReminderDate,
} from './businessRules'
import { validateDatabaseBackup } from './storage'
import { createSeedDatabase } from '@/data/seed'

describe('LEO MediEquip business rules', () => {
  it('calculates quotation totals with service add-ons and GST accurately', () => {
    const res = calculateQuoteTotals(
      [
        {
          id: 'l1',
          modelId: 'm1',
          modelCode: 'KMS-PM500',
          deviceTypeLabel: 'Patient Monitor',
          qty: 2,
          unitPriceSnapshot: 78000,
          serviceAddOn: 'Standard Install',
          serviceAddOnAmount: 9000,
          allocatedSerialIds: [],
        },
      ],
      12,
    )
    expect(res.subtotal).toBe(156000)
    expect(res.serviceAddOnTotal).toBe(9000)
    expect(res.taxAmount).toBe(19800)
    expect(res.quoteTotal).toBe(184800)
  })

  it('reconciles invoice totals, warranty credit adjustments, partial payments, and overdue status', () => {
    const res = calculateInvoiceTotals({
      equipmentAmount: 42000,
      serviceFee: 14000,
      warrantyAdjustment: -2000,
      taxRatePercent: 12,
      payments: [
        {
          id: 'p1',
          date: '2026-10-12',
          amount: 35000,
          method: 'UPI (Demo)',
          referenceNote: 'DEMO-1',
          recordedByRole: 'accounts',
        },
      ],
      currentStatus: 'posted',
      dueDate: '2026-11-30',
      referenceDate: new Date('2026-12-26T00:00:00'),
    })
    expect(res.taxAmount).toBe(6480)
    expect(res.totalAmount).toBe(60480)
    expect(res.paidAmount).toBe(35000)
    expect(res.balanceAmount).toBe(25480)
    expect(res.derivedStatus).toBe('partially_paid')
  })

  it('marks unpaid posted invoice as overdue when past due date', () => {
    const res = calculateInvoiceTotals({
      equipmentAmount: 0,
      serviceFee: 12500,
      warrantyAdjustment: 0,
      taxRatePercent: 12,
      payments: [],
      currentStatus: 'posted',
      dueDate: '2026-12-10',
      referenceDate: new Date('2026-12-26T00:00:00'),
    })
    expect(res.totalAmount).toBe(14000)
    expect(res.derivedStatus).toBe('overdue')
  })

  it('preserves voided and reversed invoice statuses', () => {
    const res = calculateInvoiceTotals({
      equipmentAmount: 50000,
      serviceFee: 0,
      warrantyAdjustment: 0,
      taxRatePercent: 12,
      payments: [],
      currentStatus: 'reversed',
      dueDate: '2026-11-01',
    })
    expect(res.derivedStatus).toBe('reversed')
  })

  it('derives warranty status and next service reminder date', () => {
    const refDate = new Date('2026-12-26T00:00:00')
    expect(deriveWarrantyStatus({ warrantyEnd: '2026-10-15', status: 'active' }, 90, refDate)).toBe('expired')
    expect(deriveWarrantyStatus({ warrantyEnd: '2027-02-15', status: 'active' }, 90, refDate)).toBe('expiring_soon')
    expect(deriveWarrantyStatus({ warrantyEnd: '2028-08-26', status: 'active' }, 90, refDate)).toBe('active')

    expect(
      getNextServiceReminderDate({
        lastServiceDate: '2026-08-26',
        warrantyStart: '2026-08-26',
        serviceIntervalMonths: 6,
      }),
    ).toBe('2027-02-26')
  })

  it('derives AMC renewal status properly', () => {
    const refDate = new Date('2026-12-26T00:00:00')
    expect(deriveAMCStatus({ endDate: '2027-01-14', status: 'active' }, 60, refDate)).toBe('expiring_soon')
    expect(deriveAMCStatus({ endDate: '2026-11-30', status: 'active' }, 60, refDate)).toBe('expired')
    expect(deriveAMCStatus({ endDate: '2027-08-31', status: 'active' }, 60, refDate)).toBe('active')
  })

  it('validates seed database backup and rejects duplicate serials', () => {
    const seed = createSeedDatabase()
    expect(validateDatabaseBackup(seed).valid).toBe(true)

    const corrupted = structuredClone(seed)
    corrupted.equipment[1].serialNumber = corrupted.equipment[0].serialNumber
    const check = validateDatabaseBackup(corrupted)
    expect(check.valid).toBe(false)
    expect(check.errors.some((e) => e.includes('Duplicate serial number'))).toBe(true)
  })
})
