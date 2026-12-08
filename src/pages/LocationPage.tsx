import { MapPin, Monitor, Plus, QrCode, Settings2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useMatch, useNavigate, useSearchParams } from 'react-router-dom'
import { LocationKpis } from '../components/LocationKpis'
import { OperationsBoard } from '../components/OperationsBoard'
import { Menu } from '../components/OperationsControls'
import { OperationsDialogs, type OperationsDialog } from '../components/OperationsDialogs'
import { GettingStarted, OperationsSidebar } from '../components/OperationsSidebar'
import { useOperationalEntries, useOperationalWorkspace } from '../hooks/useOperations'
import type { Preferences } from '../hooks/usePreferences'
import { dateKey, dateRange, listOptions, operation, publicLocationPath, visitTime, type BoardView, type EntryAction } from '../lib/operations'
import { joinPath } from '../lib/guest'
import { supabase } from '../lib/supabase'
import type { OperationalBusiness, OperationalEntry, OperationalList, OperationalLocation } from '../types/operations'
import { AnalyticsPage } from './AnalyticsPage'
import { CustomersPage } from './CustomersPage'
import { SettingsPage } from './SettingsPage'

interface LocationPageProps {
  businessId: string
  defaultLocationId: string
  email?: string
  preferences: Preferences
}

export function LocationPage({ businessId, defaultLocationId, email, preferences }: LocationPageProps) {
  const locationMatch = useMatch('/locations/:locationId/*')
  const listMatch = useMatch('/lists/:listId')
  const bookingMatch = useMatch('/bookings/:listId')
  const settingsMatch = useMatch('/settings/*')
  const customersMatch = useMatch('/customers')
  const analyticsMatch = useMatch('/analytics')
  const [search] = useSearchParams()
  const section = settingsMatch ? 'settings' : customersMatch ? 'customers' : analyticsMatch ? 'analytics' : locationMatch?.params['*'] ?? ''
  const { workspace, error, refresh, loading } = useOperationalWorkspace(businessId)
  if (!workspace) return <main className="route-state" role={error ? 'alert' : 'status'}>
    {error ? 'We couldn’t load this workspace.' : 'Loading workspace…'}
    {error && <button type="button" className="ops-button ops-primary" onClick={refresh}>Try again</button>}
  </main>

  const listId = listMatch?.params.listId ?? bookingMatch?.params.listId
  const list = listId ? workspace.lists.find(item => item.id === listId) : undefined
  const preferredLocation = search.get('location')
  const globalLocation = workspace.locations.find(item => item.id === preferredLocation)?.id
  const locationId = locationMatch?.params.locationId ?? list?.location_id ?? globalLocation ?? defaultLocationId
  const location = workspace.locations.find(item => item.id === locationId)
  if (loading && (!location || (listId && !list))) return <main className="route-state" role="status">Loading workspace…</main>
  if (!location || (listId && !list)) return <main className="route-state">
    <h1>{listId ? 'List not found' : 'Location not found'}</h1>
    <Link to={'/locations/' + defaultLocationId} className="ops-button">Return to location overview</Link>
    <button type="button" className="ops-button" onClick={refresh}>Refresh locations and lists</button>
  </main>

  return <LocationWorkspace key={location.id} email={email} preferences={preferences} business={workspace.business}
    location={location} locations={workspace.locations} lists={workspace.lists.filter(item => item.location_id === location.id)}
    list={list} section={section} settingsTab={settingsMatch?.params['*'] ?? ''}
    analyticsLocation={locationMatch && section === 'analytics' ? location.id : ''}
    refreshWorkspace={refresh} workspaceError={error} />
}

function LocationWorkspace({ business, location, locations, lists, list, section, settingsTab, analyticsLocation, preferences, email, refreshWorkspace, workspaceError }: {
  business: OperationalBusiness; location: OperationalLocation; locations: OperationalLocation[]; lists: OperationalList[]
  list?: OperationalList; section: string; settingsTab: string; analyticsLocation: string; preferences: Preferences; email?: string; refreshWorkspace: () => void; workspaceError: boolean
}) {
  const navigate = useNavigate()
  const [now, setNow] = useState(Date.now)
  const [selectedDay, setSelectedDay] = useState<string>()
  const [view, setView] = useState<BoardView>('Columns')
  const [dialog, setDialog] = useState<OperationsDialog>()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState(new Set<string>())
  const inFlight = useRef(new Set<string>())
  const timezone = location.timezone || 'UTC'
  const hour12 = !['24','24h'].includes(business.time_format ?? '')
  const today = dateKey(new Date(now), timezone)
  const day = selectedDay ?? today
  const range = dateRange(day, view)
  const boardPage = !section
  const { entries, live, error: entryError, refresh } = useOperationalEntries(boardPage ? location.id : '', range.start, range.end, today)
  const todayEntries = (entries ?? []).filter(entry => dateKey(visitTime(entry), timezone) === today)

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000)
    return () => clearInterval(timer)
  }, [])

  async function run(key: string, task: () => Promise<unknown>, success?: string) {
    if (inFlight.current.has(key)) return
    inFlight.current.add(key)
    setPending(new Set(inFlight.current))
    setError('')
    setNotice('')
    try {
      await task()
      if (success) setNotice(success)
    } catch {
      setError('We couldn’t complete that action. The workspace has been refreshed. Please try again.')
      refresh()
      refreshWorkspace()
    } finally {
      inFlight.current.delete(key)
      setPending(new Set(inFlight.current))
    }
  }

  function entryAction(entry: OperationalEntry, action: EntryAction) {
    void run(entry.id, async () => {
      await operation('entry_action', { location_id: location.id, entry_id: entry.id, current_status: entry.status, action })
      refresh()
    })
  }

  function saved(action: string, result: string) {
    setDialog(undefined)
    if (action === 'add_entry') refresh()
    else if (action === 'feedback') setNotice('Feedback submitted.')
    else refreshWorkspace()
    if (action === 'add_location') void navigate('/locations/' + result)
  }

  const titles: Record<string, string> = { analytics: 'Analytics', customers: 'Customers', profile: 'Profile', plans: 'Choose a plan', settings: 'Settings' }
  return (
    <div className="ops-shell">
      <OperationsSidebar business={business} location={location} locations={locations} lists={lists} preferences={preferences} email={email}
        addLocation={() => setDialog({ type: 'add-location' })} feedback={() => setDialog({ type: 'feedback' })}
        signOut={() => void run('logout', async () => { const result = await supabase?.auth.signOut({ scope: 'local' }); if (result?.error) throw result.error })} />
      <main className="ops-content">
        <header className="ops-header">
          <div><div className="ops-breadcrumb"><MapPin size={14} /><Link to={'/locations/' + location.id}>{location.name}</Link>
            {boardPage && <span className="ops-live" data-live={live} title={live ? 'Realtime connected' : 'Refreshing periodically'}><i />{live ? 'Live' : 'Auto-refresh'}</span>}</div>
            <h1>{titles[section] ?? list?.name ?? 'Location overview'}</h1>
          </div>
          {boardPage && <div className="ops-toolbar">
            <Menu className="ops-create" label="Create list" icon={<Plus size={17} />} items={listOptions.map(option => ({
              label: option.label, action: () => setDialog({ type: 'create-list', option }),
            }))} />
            <Menu label="Check-in" icon={<QrCode size={16} />} items={[
              { label: 'Open check-in page', to: joinPath(business.slug, location.slug), external: true },
              { label: 'Show QR code', action: () => setDialog({ type: 'qr' }) },
              { label: 'Open kiosk mode', to: publicLocationPath('kiosk', location.slug), external: true },
              { label: 'Edit check-in settings', action: () => setDialog({ type: 'edit', section: 'Check-in' }) },
            ]} />
            <Menu label="TV" icon={<Monitor size={16} />} items={[
              { label: 'Open TV display', to: publicLocationPath('tv', location.slug), external: true },
              { label: 'Copy TV link', action: () => void run('copy', () => navigator.clipboard.writeText(
                new URL(publicLocationPath('tv', location.slug), window.location.origin).href), 'TV link copied.') },
              { label: 'Edit TV display', action: () => setDialog({ type: 'edit', section: 'TV display' }) },
            ]} />
            <button className="ops-button" type="button" onClick={() => setDialog({ type: 'edit', section: 'General' })}><Settings2 size={16} />Edit location</button>
          </div>}
        </header>
        {(error || workspaceError || (entryError && boardPage)) && <div className="ops-error" role="alert">
          {error || 'Some workspace data couldn’t be refreshed.'}
          <button type="button" onClick={() => { setError(''); refresh(); refreshWorkspace() }}>Retry</button>
        </div>}
        {notice && <div className="ops-notice" role="status">{notice}<button type="button" aria-label="Dismiss message" onClick={() => setNotice('')}>×</button></div>}
        {boardPage ? (
          <>
            <LocationKpis location={location} entries={entries} todayEntries={todayEntries} now={now} hour12={hour12}
              editCapacity={() => setDialog({ type: 'edit', section: 'Location capacity' })} pending={pending.has('occupancy')}
              toggleFull={() => void run('occupancy', async () => {
                await operation('mark_full', { location_id: location.id, full: !location.turnly_settings?.marked_full })
                refreshWorkspace()
              })} />
            <OperationsBoard key={list?.id ?? 'all'} lists={list ? [list] : lists} entries={entries} now={now} timezone={timezone} hour12={hour12}
              day={day} today={today} view={view} range={range} pending={pending} setDay={date => setSelectedDay(date === today ? undefined : date)} setView={setView}
              quickAdd={(selected, date) => setDialog({ type: 'add-entry', list: selected, day: date })} entryAction={entryAction} />
            <GettingStarted hasLists={lists.length > 0} hasEntries={Boolean(entries?.length)} checkin={Boolean(location.turnly_settings?.checkin_enabled)}
              create={() => setDialog({ type: 'create-list', option: listOptions[0] })} setup={() => setDialog({ type: 'edit', section: 'Check-in' })} />
          </>
        ) : section === 'analytics' ? <AnalyticsPage businessId={business.id} locations={locations} initialLocation={analyticsLocation} hour12={hour12} />
          : section === 'customers' ? <CustomersPage businessId={business.id} hour12={hour12} />
          : section === 'settings' ? <SettingsPage businessId={business.id} businessSlug={business.slug} location={location}
            locations={locations} tab={settingsTab} refreshWorkspace={refreshWorkspace} />
          : section === 'plans' ? <Navigate replace to={'/settings/billing?location=' + location.id} />
          : section === 'profile' ? <section className="ops-section-panel"><h2>Account email</h2><p>{email ?? '—'}</p></section>
          : <p>Page not found.</p>}
      </main>
      {dialog && <OperationsDialogs dialog={dialog} location={location} businessId={business.id} businessSlug={business.slug} close={() => setDialog(undefined)} saved={saved} />}
    </div>
  )
}
