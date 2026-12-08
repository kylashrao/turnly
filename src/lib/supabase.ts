import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()

const oauthErrorKeys = ['error', 'error_code', 'error_description', 'error_uri']

export const authRedirectFailed = (() => {
  const callback = new URL(window.location.href)
  if (!['/', '/login', '/signup'].includes(callback.pathname)) return false

  const fragment = new URLSearchParams(callback.hash.slice(1))
  const queryFailed = oauthErrorKeys.some(key => callback.searchParams.has(key))
  const fragmentFailed = oauthErrorKeys.some(key => fragment.has(key))
  if (!queryFailed && !fragmentFailed) return false

  oauthErrorKeys.forEach(key => {
    callback.searchParams.delete(key)
    fragment.delete(key)
  })
  if (fragmentFailed) callback.hash = fragment.toString()
  if (callback.pathname === '/') callback.pathname = '/login'
  window.history.replaceState(window.history.state, '', callback)
  return true
})()

export const supabase = url && anonKey ? createClient(url, anonKey) : null

export async function googleSignInEnabled() {
  if (!url || !anonKey) return false
  const response = await fetch(new URL('/auth/v1/settings', url), { headers: { apikey: anonKey } })
  if (!response.ok) return true
  const settings: { external?: { google?: boolean } } = await response.json()
  return settings.external?.google !== false
}
