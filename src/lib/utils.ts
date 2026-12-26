import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { format, parseISO, isValid } from 'date-fns'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function formatINR(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(safe)
}

export function formatDate(
  isoDate?: string | null,
  pattern: string = 'dd MMM yyyy',
): string {
  if (!isoDate) return '—'
  const parsed = isoDate.length === 10 ? parseISO(`${isoDate}T00:00:00`) : parseISO(isoDate)
  if (!isValid(parsed)) return isoDate
  return format(parsed, pattern)
}

export function formatDateTime(isoDate?: string | null): string {
  if (!isoDate) return '—'
  const parsed = parseISO(isoDate)
  if (!isValid(parsed)) return isoDate
  return format(parsed, 'dd MMM yyyy, hh:mm a')
}

export function todayISO(): string {
  return format(new Date(), 'yyyy-MM-dd')
}

export function nowISO(): string {
  return new Date().toISOString()
}

export function makeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8)
  return `${prefix}-${Date.now().toString(36)}-${rand}`
}

export function nextRefNumber(prefix: string, existingRefs: string[], pad = 4): string {
  const cleanPrefix = prefix.endsWith('-') ? prefix : `${prefix}-`
  let maxNum = 0
  const regex = new RegExp(`^${cleanPrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\d+)$`, 'i')
  for (const ref of existingRefs) {
    const match = ref.match(regex)
    if (match) {
      const n = parseInt(match[1], 10)
      if (n > maxNum) maxNum = n
    }
  }
  return `${cleanPrefix}${String(maxNum + 1).padStart(pad, '0')}`
}

export function downloadBlob(content: string | Blob, filename: string, mimeType: string) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '')
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function exportToCsv(filename: string, headers: string[], rows: Array<Array<unknown>>) {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ]
  downloadBlob(`\uFEFF${lines.join('\r\n')}`, filename, 'text/csv;charset=utf-8;')
}
