import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import { DashboardPage } from '@/pages/DashboardPage'
import { EquipmentPage } from '@/pages/EquipmentPage'
import { EquipmentDetailPage } from '@/pages/EquipmentDetailPage'
import { QuotationsPage } from '@/pages/QuotationsPage'
import { QuotationDetailPage } from '@/pages/QuotationDetailPage'
import { InstallationsPage } from '@/pages/InstallationsPage'
import { InstallationDetailPage } from '@/pages/InstallationDetailPage'
import { AssetsPage } from '@/pages/AssetsPage'
import { AssetDetailPage } from '@/pages/AssetDetailPage'
import { ServicePage } from '@/pages/ServicePage'
import { ServiceDetailPage } from '@/pages/ServiceDetailPage'
import { BillingPage } from '@/pages/BillingPage'
import { InvoiceDetailPage } from '@/pages/InvoiceDetailPage'
import { ReportsPage } from '@/pages/ReportsPage'
import { SettingsPage } from '@/pages/SettingsPage'

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="equipment" element={<EquipmentPage />} />
          <Route path="equipment/:id" element={<EquipmentDetailPage />} />
          <Route path="quotations" element={<QuotationsPage />} />
          <Route path="quotations/:id" element={<QuotationDetailPage />} />
          <Route path="installations" element={<InstallationsPage />} />
          <Route path="installations/:id" element={<InstallationDetailPage />} />
          <Route path="assets" element={<AssetsPage />} />
          <Route path="assets/:id" element={<AssetDetailPage />} />
          <Route path="service" element={<ServicePage />} />
          <Route path="service/:id" element={<ServiceDetailPage />} />
          <Route path="billing" element={<BillingPage />} />
          <Route path="billing/:id" element={<InvoiceDetailPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App
