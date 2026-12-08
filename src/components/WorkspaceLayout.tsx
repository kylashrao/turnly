import { CircleAlert, LayoutDashboard, ListOrdered, LogOut, Settings2 } from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import type { Messages } from '../lib/localization'
import { supabase } from '../lib/supabase'

export function WorkspaceLayout({ messages, defaultLocationId }: { messages: Messages; defaultLocationId?: string }) {
  const [signOutError, setSignOutError] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const overview = defaultLocationId ? '/locations/' + defaultLocationId : '/demo'

  async function signOut() {
    if (!supabase || signingOut) return
    setSigningOut(true)
    setSignOutError(false)
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' })
      if (error) setSignOutError(true)
    } catch {
      setSignOutError(true)
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <div className="workspace">
      <header className="sidebar">
        <Link className="wordmark" to={overview}>
          <span className="logo"><ListOrdered size={20} aria-hidden="true" /></span>
          Turnly
        </Link>
        <nav aria-label={messages.workspace}>
          <NavLink to={overview} end><LayoutDashboard size={18} aria-hidden="true" />{messages.overview}</NavLink>
          {defaultLocationId && (
            <>
              <NavLink to="/settings"><Settings2 size={18} aria-hidden="true" />{messages.settings}</NavLink>
              <button className="sidebar-signout" onClick={signOut} disabled={signingOut}><LogOut size={18} aria-hidden="true" />Log out</button>
            </>
          )}
        </nav>
      </header>
      <main className="content">
        {!supabase && <div className="notice" role="status"><CircleAlert size={18} aria-hidden="true" />{messages.setup}</div>}
        {signOutError && <div className="notice" role="alert"><CircleAlert size={18} aria-hidden="true" />We couldn’t log you out. Please try again.</div>}
        <Outlet />
      </main>
    </div>
  )
}
