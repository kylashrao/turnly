import type { Session } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

export interface WorkspaceLocation {
  id: string
  name: string
}

type Access =
  | { state: 'loading' | 'signed-out' | 'onboarding' | 'error' }
  | { state: 'ready'; locations: WorkspaceLocation[]; businessId: string }

export function useWorkspace() {
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null)
  const [lookup, setLookup] = useState<{ userId: string; access: Access }>()
  const [attempt, setAttempt] = useState(0)
  const userId = session?.user.id

  useEffect(() => {
    const subscription = supabase?.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession))
    return () => subscription?.data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    const client = supabase
    if (!client || !userId) return
    const controller = new AbortController()

    async function load() {
      if (!client || !userId) return
      try {
        const business = await client.from('businesses').select('id').eq('owner_id', userId)
          .order('created_at').order('id').limit(1).abortSignal(controller.signal).maybeSingle()
        if (business.error) throw business.error
        let access: Access = { state: 'onboarding' }
        if (business.data) {
          const locations = await client.from('locations').select('id,name').eq('business_id', business.data.id)
            .order('created_at').order('id').abortSignal(controller.signal)
          if (locations.error || !locations.data?.length) throw locations.error ?? new Error('Missing location')
          access = { state: 'ready', locations: locations.data, businessId: business.data.id }
        }
        if (!controller.signal.aborted) setLookup({ userId, access })
      } catch {
        if (!controller.signal.aborted) setLookup({ userId, access: { state: 'error' } })
      }
    }

    void load()
    return () => controller.abort()
  }, [userId, attempt])

  let access: Access = { state: 'loading' }
  if (session === null) access = { state: 'signed-out' }
  else if (lookup && lookup.userId === userId) access = lookup.access

  function retry() {
    setLookup(undefined)
    setAttempt(value => value + 1)
  }

  return { access, retry, email: session?.user.email }
}
