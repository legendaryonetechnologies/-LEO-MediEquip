import type { ReactNode } from 'react'
import { BrandLogo } from './BrandLogo'
import { useAppStore } from '@/store/useAppStore'

interface PrintDocumentFrameProps {
  docType: string
  refNumber: string
  children: ReactNode
}

export function PrintDocumentFrame({ docType, refNumber, children }: PrintDocumentFrameProps) {
  const settings = useAppStore((s) => s.db.settings)

  return (
    <div className="print-surface rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
      <div className="mb-5 flex items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-700">
        <div>
          <BrandLogo darkSurface={false} />
          <div className="mt-2 text-xs text-slate-600 dark:text-slate-400 space-y-0.5">
            <div className="font-semibold text-slate-900 dark:text-slate-100">{settings.companyName}</div>
            <div>{settings.address}, {settings.cityState}</div>
            <div>{settings.phone} · {settings.email}</div>
            <div>GSTIN: {settings.gstinDemo}</div>
          </div>
        </div>
        <div className="text-right">
          <span className="inline-block rounded-md bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800 border border-amber-300">
            DEMO DOCUMENT
          </span>
          <h2 className="mt-2 text-lg font-bold text-navy-900 dark:text-white">{docType}</h2>
          <div className="font-mono text-xs text-slate-600 dark:text-slate-400">{refNumber}</div>
        </div>
      </div>

      {children}

      <div className="mt-6 border-t border-slate-200 pt-3 text-[10px] text-slate-500 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
        <span>{settings.invoiceFooterNote}</span>
        <span className="font-semibold shrink-0">{settings.website}</span>
      </div>
    </div>
  )
}
