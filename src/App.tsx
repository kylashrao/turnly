import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { WorkspaceLayout } from './components/WorkspaceLayout'
import { usePreferences } from './hooks/usePreferences'
import { useWorkspace } from './hooks/useWorkspace'
import { AuthPage } from './pages/AuthPage'
import { LandingPage } from './pages/LandingPage'
import { LocationPage } from './pages/LocationPage'
import { OnboardingPage } from './pages/OnboardingPage'
import { OverviewPage } from './pages/OverviewPage'
import { PublicLocationPage } from './pages/PublicLocationPage'
import { GuestTicketPage } from './pages/GuestTicketPage'
import { StandalonePage } from './pages/StandalonePage'

export default function App() {
  const preferences = usePreferences()
  const { messages } = preferences
  const { access, retry, email } = useWorkspace()
  const home = access.state === 'ready' ? '/locations/' + access.locations[0].id : '/onboarding'

  const loading = <main className="route-state" role="status">Loading your workspace…</main>
  const failure = (
    <main className="route-state">
      <p role="alert">We couldn’t load your workspace.</p>
      <button className="button button-primary" onClick={retry}>Try again</button>
    </main>
  )
  const pending = access.state === 'loading' ? loading : access.state === 'error' ? failure : null
  const redirect = <Navigate replace to={home} />
  const publicEntry = access.state === 'signed-out' ? null : pending ?? redirect
  const protectedEntry = access.state === 'signed-out' ? <Navigate replace to="/login" /> : pending

  return (
    <BrowserRouter>
      <Routes>
        <Route index element={publicEntry ?? <LandingPage preferences={preferences} />} />
        <Route path="login" element={publicEntry ?? <AuthPage key="login" signup={false} />} />
        <Route path="signup" element={publicEntry ?? <AuthPage key="signup" signup />} />
        <Route path="onboarding" element={
          protectedEntry ?? (access.state === 'onboarding'
            ? <OnboardingPage language={preferences.language} onComplete={retry} />
            : redirect)
        } />
        {['locations/:locationId/*', 'lists/:listId', 'bookings/:listId', 'settings/*', 'customers', 'analytics'].map(path => (
          <Route key={path} path={path} element={protectedEntry ?? (access.state === 'ready'
            ? <LocationPage key={access.businessId} businessId={access.businessId} defaultLocationId={access.locations[0].id}
                email={email} preferences={preferences} />
            : redirect)} />
        ))}
        {['join/:businessSlug/:locationSlug', 'b/:businessSlug/:locationSlug', 'check-in/:locationSlug'].map(path => (
          <Route key={path} path={path} element={<PublicLocationPage mode="join" preferences={preferences} />} />
        ))}
        <Route path="ticket/:entryId" element={<GuestTicketPage preferences={preferences} />} />
        <Route path="kiosk/:locationSlug" element={<PublicLocationPage key="kiosk" mode="kiosk" preferences={preferences} />} />
        <Route path="tv/:locationSlug" element={<PublicLocationPage key="tv" mode="tv" preferences={preferences} />} />
        <Route element={<WorkspaceLayout messages={messages} />}>
          <Route path="demo" element={<OverviewPage messages={messages} />} />
        </Route>
        <Route path="check-in" element={<StandalonePage messages={messages} checkIn />} />
        <Route path="*" element={<StandalonePage messages={messages} />} />
      </Routes>
    </BrowserRouter>
  )
}
