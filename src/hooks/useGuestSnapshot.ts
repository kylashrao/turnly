import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

type Snapshot<T> = { key: string; data?: T | null; failed: boolean }
const channelRemovals = new Map<string, Promise<unknown>>()

// Public Broadcast topics carry invalidations only. Guest data stays behind its scoped RPC.
export function useGuestSnapshot<T extends { id?: string; location?: { id: string } }>(rpc: string, serializedArgs: string, entryId?: string) {
  const key = rpc + serializedArgs
  const [snapshot, setSnapshot] = useState<Snapshot<T>>()
  const [attempt, setAttempt] = useState(0)
  const data = supabase ? (snapshot?.key === key ? snapshot.data : undefined) : null
  const locationId = data?.location?.id ?? data?.id
  const refresh = useCallback(() => setAttempt(value => value + 1), [])

  useEffect(() => {
    const client = supabase
    if (!client) return
    const controller = new AbortController()
    async function load() {
      if (!client) return
      try {
        const { data, error } = await client.rpc(rpc, JSON.parse(serializedArgs)).abortSignal(controller.signal)
        if (error) throw error
        if (!controller.signal.aborted) setSnapshot({ key, data: data as T | null, failed: false })
      } catch {
        if (!controller.signal.aborted) setSnapshot(current => ({
          key, data: current?.key === key ? current.data : undefined, failed: true,
        }))
      }
    }
    void load()
    return () => controller.abort()
  }, [rpc, serializedArgs, key, attempt])

  useEffect(() => {
    const client = supabase
    if (!client) return
    let stopped = false
    let debounce: ReturnType<typeof setTimeout> | undefined
    const topics = locationId ? [
      'turnly:location:' + locationId,
      ...(entryId ? ['turnly:ticket:' + entryId] : []),
    ] : []
    // Leading window prevents a burst of changes from indefinitely delaying refresh.
    function invalidate() {
      if (debounce) return
      debounce = setTimeout(() => { debounce = undefined; refresh() }, 180)
    }
    const channels = new Map<string, ReturnType<typeof client.channel>>()
    for (const topic of topics) {
      void Promise.resolve(channelRemovals.get(topic)).then(() => {
        if (stopped) return
        const channel = client.channel(topic)
          .on('broadcast', { event: 'changed' }, invalidate)
          .subscribe(status => { if (!stopped && status === 'SUBSCRIBED') invalidate() })
        channels.set(topic, channel)
      })
    }
    const fallback = setInterval(() => {
      if (!document.hidden) invalidate()
    }, 15000)
    window.addEventListener('focus', invalidate)
    return () => {
      stopped = true
      clearTimeout(debounce)
      clearInterval(fallback)
      window.removeEventListener('focus', invalidate)
      channels.forEach((channel, topic) => {
        const removal = client.removeChannel(channel).catch(() => undefined)
        channelRemovals.set(topic, removal)
        void removal.then(() => { if (channelRemovals.get(topic) === removal) channelRemovals.delete(topic) })
      })
    }
  }, [locationId, entryId, refresh])

  return {
    data,
    failed: snapshot?.key === key && snapshot.failed,
    refresh,
  }
}
