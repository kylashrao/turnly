import { Navigate, NavLink, useLocation } from 'react-router-dom'
import { settingsTabs } from '../lib/workspaceAdmin'
import type { OperationalLocation } from '../types/operations'
import { BusinessSettingsPanel } from '../components/settings/BusinessSettingsPanel'
import { BillingSettingsPanel } from '../components/settings/BillingSettingsPanel'
import { IntegrationsSettingsPanel } from '../components/settings/IntegrationsSettingsPanel'
import { ServicesSettingsPanel } from '../components/settings/ServicesSettingsPanel'
import { StaffSettingsPanel } from '../components/settings/StaffSettingsPanel'

export function SettingsPage({ businessId, businessSlug, locations, location, tab, refreshWorkspace }: {
  businessId: string; businessSlug: string; locations: OperationalLocation[]; location: OperationalLocation
  tab: string; refreshWorkspace: () => void
}) {
  const { search } = useLocation()
  if (!tab) return <Navigate replace to={'/settings/business' + search} />
  return <div className="admin-page">
    <nav className="admin-tabs" aria-label="Settings">
      {settingsTabs.map(([key, label]) => <NavLink key={key} to={'/settings/' + key + search} end>{label}</NavLink>)}
    </nav>
    {tab === 'business' ? <BusinessSettingsPanel businessId={businessId} location={location} refreshWorkspace={refreshWorkspace} />
      : tab === 'staff' ? <StaffSettingsPanel businessId={businessId} />
        : tab === 'billing' ? <BillingSettingsPanel businessId={businessId} />
          : tab === 'integrations' ? <IntegrationsSettingsPanel businessId={businessId} businessSlug={businessSlug} location={location} />
            : tab === 'services' ? <ServicesSettingsPanel businessId={businessId} locations={locations} />
              : <p className="admin-empty">Settings page not found.</p>}
  </div>
}
