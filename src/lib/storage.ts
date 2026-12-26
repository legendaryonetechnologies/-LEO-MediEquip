import { SCHEMA_VERSION, type AppDatabase } from '@/types/domain'
import { createSeedDatabase } from '@/data/seed'

export const STORAGE_KEY = 'leo_mediequip_db_v1'

export interface ValidationResult {
  valid: boolean
  errors: string[]
  summary?: {
    equipment: number
    quotations: number
    installations: number
    assets: number
    amcContracts: number
    serviceTickets: number
    invoices: number
    supplierPOs: number
  }
}

export function loadDatabase(): AppDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      const seed = createSeedDatabase()
      saveDatabase(seed)
      return seed
    }
    const parsed = JSON.parse(raw) as AppDatabase
    const check = validateDatabaseBackup(parsed)
    if (!check.valid) {
      // Do not silently corrupt or wipe unknown data; return seed only if completely broken
      console.warn('LEO MediEquip stored DB validation warnings:', check.errors)
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.equipment)) {
        const seed = createSeedDatabase()
        saveDatabase(seed)
        return seed
      }
    }
    return parsed
  } catch (err) {
    console.error('Failed to load LEO MediEquip database:', err)
    const seed = createSeedDatabase()
    saveDatabase(seed)
    return seed
  }
}

export function saveDatabase(db: AppDatabase): void {
  try {
    const payload: AppDatabase = {
      ...db,
      schemaVersion: SCHEMA_VERSION,
      lastSavedAt: new Date().toISOString(),
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
  } catch (err) {
    console.error('Failed to persist LEO MediEquip database:', err)
  }
}

export function validateDatabaseBackup(data: unknown): ValidationResult {
  const errors: string[] = []
  if (!data || typeof data !== 'object') {
    return { valid: false, errors: ['Backup file is not a valid JSON object.'] }
  }
  const db = data as Partial<AppDatabase>

  if (typeof db.schemaVersion !== 'number') {
    errors.push('Missing or invalid schemaVersion field.')
  }

  const requiredArrays: Array<keyof AppDatabase> = [
    'branches',
    'customers',
    'models',
    'equipment',
    'quotations',
    'installations',
    'assets',
    'amcContracts',
    'serviceTickets',
    'invoices',
    'supplierPOs',
    'activityLog',
  ]

  for (const key of requiredArrays) {
    if (!Array.isArray(db[key])) {
      errors.push(`Collection "${key}" is missing or not an array.`)
    }
  }

  if (!db.settings || typeof db.settings !== 'object') {
    errors.push('Settings object is missing or invalid.')
  }

  if (errors.length > 0) {
    return { valid: false, errors }
  }

  // Referential integrity & duplicate serial check
  const serialSet = new Set<string>()
  const eqIdSet = new Set<string>()
  for (const eq of db.equipment ?? []) {
    if (!eq.id || !eq.serialNumber) {
      errors.push(`Equipment record missing id or serialNumber (${eq.refId ?? 'unknown'}).`)
      continue
    }
    if (eqIdSet.has(eq.id)) {
      errors.push(`Duplicate equipment id: ${eq.id}`)
    }
    eqIdSet.add(eq.id)
    const snKey = eq.serialNumber.trim().toLowerCase()
    if (serialSet.has(snKey)) {
      errors.push(`Duplicate serial number detected: ${eq.serialNumber}`)
    }
    serialSet.add(snKey)
  }

  const customerIdSet = new Set((db.customers ?? []).map((c) => c.id))
  for (const q of db.quotations ?? []) {
    if (q.customerId && !customerIdSet.has(q.customerId)) {
      errors.push(`Quotation ${q.refId} references missing customer id: ${q.customerId}`)
    }
  }

  const assetIdSet = new Set((db.assets ?? []).map((a) => a.id))
  for (const amc of db.amcContracts ?? []) {
    if (amc.assetId && !assetIdSet.has(amc.assetId)) {
      errors.push(`AMC ${amc.refId} references missing asset id: ${amc.assetId}`)
    }
  }
  for (const tkt of db.serviceTickets ?? []) {
    if (tkt.assetId && !assetIdSet.has(tkt.assetId)) {
      errors.push(`Service ticket ${tkt.refId} references missing asset id: ${tkt.assetId}`)
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    summary: {
      equipment: db.equipment?.length ?? 0,
      quotations: db.quotations?.length ?? 0,
      installations: db.installations?.length ?? 0,
      assets: db.assets?.length ?? 0,
      amcContracts: db.amcContracts?.length ?? 0,
      serviceTickets: db.serviceTickets?.length ?? 0,
      invoices: db.invoices?.length ?? 0,
      supplierPOs: db.supplierPOs?.length ?? 0,
    },
  }
}
