import { BarChart3, ChevronDown, ChevronsUpDown, CircleHelp, LayoutDashboard, ListOrdered, LogOut, MapPin, Settings2, UserRound, UsersRound } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import type { Preferences } from '../hooks/usePreferences'
import { themes } from '../hooks/usePreferences'
import { languages, type Language } from '../lib/localization'
import { listPath } from '../lib/operations'
import type { OperationalBusiness, OperationalList, OperationalLocation } from '../types/operations'
import { Menu } from './OperationsControls'

export function OperationsSidebar({ business, location, locations, lists, preferences, email, addLocation, feedback, signOut }: {
  business: OperationalBusiness; location: OperationalLocation; locations: OperationalLocation[]; lists: OperationalList[]
  preferences: Preferences; email?: string; addLocation: () => void; feedback: () => void; signOut: () => void
}) {
  const trialEnd = business.trial_ends_at ? new Date(business.trial_ends_at) : null
  const trialActive = trialEnd && trialEnd.getTime() > Date.now()
  const credits = business.messaging_credits ?? 0
  const allowance = business.turnly_credit_allowance
  const overview = '/locations/' + location.id
  return (
    <aside className="ops-sidebar">
      <NavLink to={overview} className="wordmark ops-brand"><span className="logo"><ListOrdered size={20} aria-hidden="true" /></span>Turnly</NavLink>
      <div className="ops-switcher"><span>{business.name}</span>
        <Menu className="location-switcher" label={location.name} icon={<MapPin size={16} aria-hidden="true" />} items={[
          ...locations.map(item => ({ label: locations.filter(other => other.name === item.name).length > 1 ? [item.name, item.city || item.address || item.id.slice(0, 6)].join(' · ') : item.name, to: '/locations/' + item.id })),
          { label: '+ Add location', action: addLocation },
        ]} />
      </div>
      <nav className="ops-nav" aria-label="Workspace">
        <NavLink end to={overview}><LayoutDashboard size={17} />Location overview</NavLink>
        <NavLink to={'/analytics?location=' + location.id}><BarChart3 size={17} />Analytics</NavLink>
        <NavLink to={'/customers?location=' + location.id}><UsersRound size={17} />Customers</NavLink>
      </nav>
      <nav className="ops-nav ops-list-nav" aria-label="Lists">
        <h2>Lists</h2>
        {lists.map(list => <NavLink key={list.id} to={listPath(list)}><i className="list-dot" data-active={list.is_active} aria-hidden="true" />
          <span>{list.name}</span><span className="sr-only">{list.is_active ? 'Active' : 'Inactive'}</span></NavLink>)}
        {!lists.length && <p>No lists yet</p>}
      </nav>
      <div className="ops-sidebar-bottom">
        <section className="ops-plan">
          <strong>{business.turnly_plan_name || (trialActive ? 'Free trial' : trialEnd ? 'Trial ended' : 'Your plan')}</strong>
          {trialActive && <small>Ends {new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(trialEnd)}</small>}
          <label><span>Messaging credits</span><strong>{credits}</strong></label>
          <progress aria-label="Remaining messaging credits" max={allowance && allowance > 0 ? allowance : undefined}
            value={allowance && allowance > 0 ? Math.min(credits, allowance) : undefined} />
          <NavLink className="ops-button" to={'/settings/billing?location=' + location.id}>Choose a plan</NavLink>
        </section>
        <nav className="ops-nav" aria-label="Account">
          <NavLink to={'/settings/business?location=' + location.id}><Settings2 size={17} />Settings</NavLink>
        </nav>
        <details className="ops-user">
          <summary><span className="user-avatar">{email?.[0]?.toUpperCase() ?? <UserRound size={15} />}</span>
            <span>{email || 'My account'}</span><ChevronsUpDown size={15} /></summary>
          <div>
            <label>Language<select aria-label="Language" value={preferences.language} onChange={event => preferences.update({ language: event.target.value as Language })}>
              {Object.entries(languages).map(([code, name]) => <option value={code} key={code} lang={code}>{name}</option>)}
            </select></label>
            <label>Theme<select aria-label="Theme" value={preferences.theme} onChange={event => preferences.update({ theme: event.target.value as Preferences['theme'] })}>
              {themes.map(theme => <option key={theme} value={theme}>{preferences.messages[theme]}</option>)}
            </select></label>
            <button type="button" onClick={feedback}><CircleHelp size={16} />Contact support</button>
            <NavLink to={overview + '/profile'}><UserRound size={16} />Profile</NavLink>
            <button type="button" onClick={signOut}><LogOut size={16} />Log out</button>
          </div>
        </details>
      </div>
    </aside>
  )
}

export function GettingStarted({ hasLists, hasEntries, checkin, create, setup }: {
  hasLists: boolean; hasEntries: boolean; checkin: boolean; create: () => void; setup: () => void
}) {
  const steps = [{ name: 'Create your first list', done: hasLists, action: create },
    { name: 'Add your first guest', done: hasEntries }, { name: 'Enable online check-in', done: checkin, action: setup }]
  return (
    <details className="getting-started">
      <summary>Getting started <span>{steps.filter(step => step.done).length} / {steps.length}</span><ChevronDown size={16} /></summary>
      <ol>{steps.map(step => (
        <li key={step.name}><span aria-label={step.done ? 'Complete' : 'Incomplete'}>{step.done ? '✓' : '○'}</span>
          {step.action && !step.done ? <button type="button" onClick={step.action}>{step.name}</button> : step.name}</li>
      ))}</ol>
    </details>
  )
}
