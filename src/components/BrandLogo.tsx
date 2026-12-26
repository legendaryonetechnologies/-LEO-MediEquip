import { useState } from 'react'
import { cn } from '@/lib/utils'

interface BrandLogoProps {
  compact?: boolean
  darkSurface?: boolean
  className?: string
}

export function BrandLogo({ compact = false, darkSurface = true, className }: BrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false)

  return (
    <div className={cn('flex items-center gap-2.5 select-none', className)}>
      {!imgFailed ? (
        <div
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg overflow-hidden p-1',
            darkSurface ? 'bg-white/95 shadow-sm' : 'bg-navy-900/5 border border-slate-200',
          )}
        >
          <img
            src="/logo.png"
            alt="Legendary One official logo"
            className="h-full w-full object-contain"
            onError={() => setImgFailed(true)}
          />
        </div>
      ) : (
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-cyan-500 text-navy-950 font-display font-extrabold text-sm">
          LO
        </div>
      )}
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div
            className={cn(
              'font-display text-[15px] font-bold tracking-tight truncate',
              darkSurface ? 'text-white' : 'text-navy-900 dark:text-white',
            )}
          >
            LEO <span className={darkSurface ? 'text-cyan-400' : 'text-cyan-600 dark:text-cyan-400'}>MediEquip</span>
          </div>
          <div
            className={cn(
              'text-[10px] font-medium tracking-wide truncate',
              darkSurface ? 'text-slate-300/80' : 'text-slate-500 dark:text-slate-400',
            )}
          >
            Powered by Legendary One
          </div>
        </div>
      )}
    </div>
  )
}
