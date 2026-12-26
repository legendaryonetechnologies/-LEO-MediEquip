import { useMemo, useState, useRef, useEffect } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Package,
  FileText,
  CalendarCheck2,
  ShieldCheck,
  Wrench,
  ReceiptIndianRupee,
  BarChart3,
  Settings,
  Search,
  Bell,
  Sun,
  Moon,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  UserCheck,
  AlertTriangle,
  Clock,
  ArrowRight,
} from 'lucide-react'
import { BrandLogo } from './BrandLogo'
import { ToastContainer } from './ToastContainer'
import { useAppStore } from '@/store/useAppStore'
import { ROLES, ROLE_LIST } from '@/lib/roles'
import { deriveWarrantyStatus, getDaysUntil, isInvoiceOutstanding } from '@/lib/businessRules'
import { cn } from '@/lib/utils'

interface NavItem {
  to: string
  label: string
  icon: typeof LayoutDashboard
  badge?: number
  permissionKey?: 'equipment' | 'quotations' | 'installations' | 'assets' | 'service' | 'billing' | 'reports' | 'settings'
}

export function AppShell() {
  const location = useLocation()
  const navigate = useNavigate()
  const {
    db,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileMenuOpen,
    setMobileMenuOpen,
    setActiveRole,
    toggleTheme,
  } = useAppStore()

  const activeRole = ROLES[db.activeRole]
  const [searchQuery, setSearchQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [roleOpen, setRoleOpen] = useState(false)
  const searchRef = useRef<HTMLDivElement>(null)
  const notifRef = useRef<HTMLDivElement>(null)
  const roleRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) setSearchOpen(false)
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false)
      if (roleRef.current && !roleRef.current.contains(e.target as Node)) setRoleOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  // Keyboard shortcut Ctrl+K or / for global search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        const input = document.getElementById('leo-global-search')
        input?.focus()
        setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Derive live notification badges
  const pendingQuotesCount = useMemo(
    () => db.quotations.filter((q) => !q.archived && q.status === 'pending_approval').length,
    [db.quotations],
  )
  const expiringAssetsCount = useMemo(
    () =>
      db.assets.filter((a) => {
        if (a.archived) return false
        const st = deriveWarrantyStatus(a, db.settings.warrantyExpiryWarningDays)
        return st === 'expiring_soon' || st === 'expired'
      }).length,
    [db.assets, db.settings.warrantyExpiryWarningDays],
  )
  const openTicketsCount = useMemo(
    () =>
      db.serviceTickets.filter(
        (t) => !t.archived && (t.status === 'open' || t.status === 'scheduled' || t.status === 'in_progress'),
      ).length,
    [db.serviceTickets],
  )
  const overdueInvoicesCount = useMemo(
    () =>
      db.invoices.filter((i) => {
        if (!isInvoiceOutstanding(i)) return false
        const d = getDaysUntil(i.dueDate)
        return d !== null && d < 0
      }).length,
    [db.invoices],
  )

  const alerts = useMemo(() => {
    const list: Array<{ id: string; title: string; subtitle: string; to: string; tone: 'warning' | 'danger' | 'info' }> = []
    for (const q of db.quotations.filter((x) => !x.archived && x.status === 'pending_approval').slice(0, 3)) {
      list.push({
        id: `n-q-${q.id}`,
        title: `Quote awaiting approval: ${q.refId}`,
        subtitle: q.institutionAlias,
        to: `/quotations/${q.id}`,
        tone: 'warning',
      })
    }
    for (const i of db.invoices.filter((x) => isInvoiceOutstanding(x) && (getDaysUntil(x.dueDate) ?? 1) < 0).slice(0, 3)) {
      list.push({
        id: `n-inv-${i.id}`,
        title: `Overdue invoice: ${i.invoiceNumber}`,
        subtitle: i.institutionAlias,
        to: `/billing/${i.id}`,
        tone: 'danger',
      })
    }
    for (const a of db.assets
      .filter((x) => !x.archived && deriveWarrantyStatus(x, db.settings.warrantyExpiryWarningDays) === 'expiring_soon')
      .slice(0, 2)) {
      list.push({
        id: `n-ast-${a.id}`,
        title: `Warranty expiring soon: ${a.serialNumber}`,
        subtitle: `${a.institutionAlias} · ends ${a.warrantyEnd}`,
        to: `/assets/${a.id}`,
        tone: 'warning',
      })
    }
    for (const inst of db.installations.filter((x) => !x.archived && x.status === 'scheduled').slice(0, 2)) {
      list.push({
        id: `n-inst-${inst.id}`,
        title: `Upcoming handover: ${inst.refId}`,
        subtitle: `${inst.institutionAlias} · ${inst.appointmentDate}`,
        to: `/installations/${inst.id}`,
        tone: 'info',
      })
    }
    return list
  }, [db.quotations, db.invoices, db.assets, db.installations, db.settings.warrantyExpiryWarningDays])

  const navGroups: Array<{ label: string; items: NavItem[] }> = [
    {
      label: 'Operations',
      items: [
        { to: '/', label: 'Dashboard', icon: LayoutDashboard },
        { to: '/equipment', label: 'Equipment & Serials', icon: Package, permissionKey: 'equipment' },
        { to: '/quotations', label: 'Customers & Quotes', icon: FileText, badge: pendingQuotesCount || undefined, permissionKey: 'quotations' },
        { to: '/installations', label: 'Installations & Handover', icon: CalendarCheck2, permissionKey: 'installations' },
      ],
    },
    {
      label: 'Lifecycle & Service',
      items: [
        { to: '/assets', label: 'Asset & Warranty', icon: ShieldCheck, badge: expiringAssetsCount || undefined, permissionKey: 'assets' },
        { to: '/service', label: 'Service & AMC', icon: Wrench, badge: openTicketsCount || undefined, permissionKey: 'service' },
        { to: '/billing', label: 'Billing & Accounts', icon: ReceiptIndianRupee, badge: overdueInvoicesCount || undefined, permissionKey: 'billing' },
      ],
    },
    {
      label: 'Insights & System',
      items: [
        { to: '/reports', label: 'Reports & Analytics', icon: BarChart3, permissionKey: 'reports' },
        { to: '/settings', label: 'Settings & Data', icon: Settings, permissionKey: 'settings' },
      ],
    },
  ]

  // Live Global Search across all modules
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return []
    const results: Array<{ id: string; group: string; title: string; subtitle: string; to: string }> = []

    for (const eq of db.equipment) {
      if (
        eq.refId.toLowerCase().includes(q) ||
        eq.serialNumber.toLowerCase().includes(q) ||
        eq.modelCode.toLowerCase().includes(q) ||
        eq.deviceTypeLabel.toLowerCase().includes(q) ||
        eq.manufacturerLabel.toLowerCase().includes(q)
      ) {
        results.push({
          id: `sr-eq-${eq.id}`,
          group: 'Equipment',
          title: `${eq.serialNumber} · ${eq.modelCode}`,
          subtitle: `${eq.refId} · ${eq.deviceTypeLabel} (${eq.stockStatus.replace(/_/g, ' ')})`,
          to: `/equipment/${eq.id}`,
        })
      }
    }
    for (const qt of db.quotations) {
      if (qt.refId.toLowerCase().includes(q) || qt.institutionAlias.toLowerCase().includes(q) || qt.siteName.toLowerCase().includes(q)) {
        results.push({
          id: `sr-qt-${qt.id}`,
          group: 'Quotations',
          title: `${qt.refId} · ${qt.institutionAlias}`,
          subtitle: `${qt.siteName} · ${qt.status.replace(/_/g, ' ')}`,
          to: `/quotations/${qt.id}`,
        })
      }
    }
    for (const inst of db.installations) {
      if (inst.refId.toLowerCase().includes(q) || inst.institutionAlias.toLowerCase().includes(q) || inst.installerName.toLowerCase().includes(q)) {
        results.push({
          id: `sr-in-${inst.id}`,
          group: 'Installations',
          title: `${inst.refId} · ${inst.institutionAlias}`,
          subtitle: `${inst.appointmentDate} · ${inst.installerName}`,
          to: `/installations/${inst.id}`,
        })
      }
    }
    for (const ast of db.assets) {
      if (
        ast.refId.toLowerCase().includes(q) ||
        ast.customerAssetId.toLowerCase().includes(q) ||
        ast.serialNumber.toLowerCase().includes(q) ||
        ast.institutionAlias.toLowerCase().includes(q)
      ) {
        results.push({
          id: `sr-as-${ast.id}`,
          group: 'Assets',
          title: `${ast.customerAssetId} (${ast.serialNumber})`,
          subtitle: `${ast.institutionAlias} · warranty ends ${ast.warrantyEnd}`,
          to: `/assets/${ast.id}`,
        })
      }
    }
    for (const tkt of db.serviceTickets) {
      if (
        tkt.refId.toLowerCase().includes(q) ||
        tkt.serialNumber.toLowerCase().includes(q) ||
        tkt.institutionAlias.toLowerCase().includes(q) ||
        tkt.assignedTechnician.toLowerCase().includes(q)
      ) {
        results.push({
          id: `sr-tk-${tkt.id}`,
          group: 'Service Ticket',
          title: `${tkt.refId} · ${tkt.serialNumber}`,
          subtitle: `${tkt.institutionAlias} · ${tkt.assignedTechnician}`,
          to: `/service/${tkt.id}`,
        })
      }
    }
    for (const inv of db.invoices) {
      if (inv.refId.toLowerCase().includes(q) || inv.invoiceNumber.toLowerCase().includes(q) || inv.institutionAlias.toLowerCase().includes(q)) {
        results.push({
          id: `sr-iv-${inv.id}`,
          group: 'Billing',
          title: `${inv.invoiceNumber} · ${inv.institutionAlias}`,
          subtitle: `${inv.refId} · ${inv.status.replace(/_/g, ' ')}`,
          to: `/billing/${inv.id}`,
        })
      }
    }
    return results.slice(0, 12)
  }, [searchQuery, db])

  // Breadcrumb title from path
  const currentBreadcrumb = useMemo(() => {
    const seg = location.pathname.split('/').filter(Boolean)[0]
    const labels: Record<string, string> = {
      equipment: 'Equipment Catalogue & Serials',
      quotations: 'Customers & Quotations',
      installations: 'Installations & Handover',
      assets: 'Asset & Warranty Register',
      service: 'Service & AMC',
      billing: 'Billing & Supplier Accounts',
      reports: 'Reports & Analytics',
      settings: 'Settings & Data',
    }
    return seg ? labels[seg] ?? seg : 'Operational Dashboard'
  }, [location.pathname])

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-navy-900 text-slate-200">
      <div
        className={cn(
          'flex h-16 shrink-0 items-center border-b border-white/10 px-4',
          sidebarCollapsed && !isMobile ? 'justify-center px-2' : 'justify-between',
        )}
      >
        <BrandLogo compact={sidebarCollapsed && !isMobile} darkSurface />
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Main navigation">
        {navGroups.map((group) => (
          <div key={group.label}>
            {(!sidebarCollapsed || isMobile) && (
              <div className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-400/80">
                {group.label}
              </div>
            )}
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon
                const canView = item.permissionKey
                  ? activeRole.permissions[item.permissionKey].view
                  : true
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={() => isMobile && setMobileMenuOpen(false)}
                    title={sidebarCollapsed && !isMobile ? item.label : undefined}
                    className={({ isActive }) =>
                      cn(
                        'group flex items-center gap-3 rounded-xl px-2.5 py-2 text-[13px] font-medium transition-colors',
                        sidebarCollapsed && !isMobile && 'justify-center px-2',
                        isActive
                          ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-inset ring-cyan-400/30'
                          : 'text-slate-300 hover:bg-white/8 hover:text-white',
                        !canView && 'opacity-50',
                      )
                    }
                  >
                    <Icon className="h-[18px] w-[18px] shrink-0" />
                    {(!sidebarCollapsed || isMobile) && (
                      <>
                        <span className="truncate flex-1">{item.label}</span>
                        {item.badge !== undefined && (
                          <span className="rounded-full bg-cyan-500/25 px-1.5 py-0.5 text-[10px] font-bold text-cyan-200 tabular-nums">
                            {item.badge}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                )
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 p-3">
        {(!sidebarCollapsed || isMobile) ? (
          <div className="rounded-xl bg-navy-950/60 p-3 text-[11px] text-slate-300">
            <div className="flex items-center gap-1.5 font-semibold text-cyan-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              DEMO SESSION ACTIVE
            </div>
            <p className="mt-1 text-[10px] text-slate-400 leading-relaxed">
              Local browser storage only. No clinical advice or real transactions.
            </p>
          </div>
        ) : (
          <div className="flex justify-center" title="Demo session active">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
          </div>
        )}
        {!isMobile && (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/10 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            {!sidebarCollapsed && <span>Collapse</span>}
          </button>
        )}
      </div>
    </div>
  )

  return (
    <div className="flex h-screen overflow-hidden bg-[#f4f7fb] dark:bg-[#071120]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'no-print hidden lg:flex flex-col shrink-0 transition-[width] duration-200 border-r border-navy-800/60',
          sidebarCollapsed ? 'w-[72px]' : 'w-[252px]',
        )}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-navy-950/60 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative flex w-[270px] max-w-[82vw] flex-col shadow-2xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Header */}
        <header className="no-print flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200/90 bg-white px-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:block min-w-0">
              <div className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                LEO MediEquip
              </div>
              <div className="truncate text-sm font-bold text-navy-900 dark:text-white">
                {currentBreadcrumb}
              </div>
            </div>
          </div>

          {/* Global Search */}
          <div ref={searchRef} className="relative flex-1 max-w-md">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="leo-global-search"
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setSearchOpen(true)
                }}
                placeholder="Search serials, quotes, assets, invoices… (Ctrl+K)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-cyan-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            {searchOpen && searchQuery.trim() && (
              <div className="absolute left-0 right-0 top-full z-40 mt-2 max-h-80 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                {searchResults.length === 0 ? (
                  <div className="px-3 py-6 text-center text-xs text-slate-500">
                    No matching records for &ldquo;{searchQuery}&rdquo;
                  </div>
                ) : (
                  searchResults.map((res) => (
                    <button
                      key={res.id}
                      type="button"
                      onClick={() => {
                        navigate(res.to)
                        setSearchOpen(false)
                        setSearchQuery('')
                      }}
                      className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-navy-50 px-1.5 py-0.5 text-[10px] font-bold text-navy-700 dark:bg-navy-800 dark:text-cyan-300">
                            {res.group}
                          </span>
                          <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {res.title}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {res.subtitle}
                        </div>
                      </div>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Toggle light or dark theme"
              title="Toggle appearance"
            >
              {db.settings.theme === 'dark' ? (
                <Sun className="h-[18px] w-[18px] text-amber-400" />
              ) : (
                <Moon className="h-[18px] w-[18px]" />
              )}
            </button>

            {/* Notifications */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen(!notifOpen)}
                className="relative rounded-xl p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                aria-label="Open notifications"
              >
                <Bell className="h-[18px] w-[18px]" />
                {alerts.length > 0 && (
                  <span className="absolute right-1.5 top-1.5 flex h-2 w-2 rounded-full bg-cyan-500 ring-2 ring-white dark:ring-slate-900" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 top-full z-40 mt-2 w-80 max-w-[90vw] rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900 overflow-hidden">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
                    <span className="text-xs font-bold text-navy-900 dark:text-white">
                      Operational Alerts ({alerts.length})
                    </span>
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-cyan-600">
                      Live
                    </span>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {alerts.length === 0 ? (
                      <div className="px-4 py-8 text-center text-xs text-slate-500">
                        All clear — no pending exceptions right now.
                      </div>
                    ) : (
                      alerts.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => {
                            navigate(a.to)
                            setNotifOpen(false)
                          }}
                          className="flex w-full items-start gap-2.5 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70"
                        >
                          {a.tone === 'danger' ? (
                            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-500" />
                          ) : a.tone === 'warning' ? (
                            <Clock className="h-4 w-4 shrink-0 mt-0.5 text-amber-500" />
                          ) : (
                            <CalendarCheck2 className="h-4 w-4 shrink-0 mt-0.5 text-cyan-600" />
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                              {a.title}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {a.subtitle}
                            </div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Role Switcher */}
            <div ref={roleRef} className="relative">
              <button
                type="button"
                onClick={() => setRoleOpen(!roleOpen)}
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 dark:hover:bg-slate-800"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-navy-900 text-[11px] font-bold text-cyan-300 dark:bg-cyan-600 dark:text-white">
                  {activeRole.avatarInitials}
                </div>
                <div className="hidden md:block leading-tight">
                  <div className="text-xs font-semibold text-navy-900 dark:text-white">
                    {activeRole.label}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Demo Role</div>
                </div>
              </button>

              {roleOpen && (
                <div className="absolute right-0 top-full z-40 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <div className="px-2.5 py-1.5 border-b border-slate-100 dark:border-slate-800 mb-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-navy-900 dark:text-white">
                      <UserCheck className="h-3.5 w-3.5 text-cyan-600" />
                      Switch Demo Role
                    </div>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Simulated frontend permissions only — not production auth.
                    </p>
                  </div>
                  {ROLE_LIST.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        setActiveRole(r.id)
                        setRoleOpen(false)
                      }}
                      className={cn(
                        'flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition',
                        r.id === db.activeRole
                          ? 'bg-cyan-50 text-navy-900 dark:bg-cyan-950/50 dark:text-cyan-200'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800',
                      )}
                    >
                      <div
                        className={cn(
                          'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold',
                          r.id === db.activeRole
                            ? 'bg-cyan-600 text-white'
                            : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
                        )}
                      >
                        {r.avatarInitials}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold">{r.label}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                          {r.description}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Workspace */}
        <main className="flex-1 overflow-y-auto px-4 py-5 sm:px-6 lg:px-7">
          <div className="mx-auto max-w-[1440px]">
            <Outlet />
          </div>
          <footer className="no-print mx-auto mt-10 max-w-[1440px] border-t border-slate-200/70 pt-4 pb-6 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <strong className="text-navy-900 dark:text-slate-200">LEO MediEquip</strong> · Administrative Demonstration (Frontend-Only Synthetic Data) ·{' '}
              <span className="text-cyan-700 dark:text-cyan-400">Powered by Legendary One</span>
            </div>
            <div>{db.settings.tagline} · Not a clinical or regulated decision system.</div>
          </footer>
        </main>
      </div>

      <ToastContainer />
    </div>
  )
}
