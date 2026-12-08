import { useCallback, useEffect, useRef, useState } from 'react'
import { shiftDay } from '../lib/operations'
import { supabase } from '../lib/supabase'
import type { OperationalBusiness, OperationalEntry, OperationalList, OperationalLocation } from '../types/operations'

export function useOperationalWorkspace(businessId: string) {
  const [workspace, setWorkspace] = useState<{ business: OperationalBusiness; locations: OperationalLocation[]; lists: OperationalList[] }>()
  const [error, setError] = useState(false)
  const [version, setVersion] = useState(0)
  const [settledVersion, setSettledVersion] = useState(-1)
  const refresh = useCallback(() => setVersion(current => current + 1), [])

  useEffect(() => {
    const client = supabase
    if (!client) return
    const controller = new AbortController()
    const load = async () => {
      try {
        const [business, locations] = await Promise.all([
          client.from('businesses').select('id,name,slug,time_format,trial_ends_at,messaging_credits,turnly_plan_name,turnly_credit_allowance').eq('id', businessId).abortSignal(controller.signal).single(),
          client.from('locations').select('id,business_id,name,slug,address,city,timezone,capacity,current_occupancy,served_at_once,default_service_minutes,turnly_settings')
            .eq('business_id', businessId).order('created_at').order('id').abortSignal(controller.signal),
        ])
        if (business.error || locations.error) throw business.error ?? locations.error
        const ids = locations.data.map(location => location.id)
        const lists = ids.length > 0
          ? await client.from('lists').select('id,location_id,name,list_type,is_active').in('location_id', ids)
            .order('created_at').order('id').abortSignal(controller.signal)
          : { data: [], error: null }
        if (lists.error) throw lists.error
        if (!controller.signal.aborted) {
          setWorkspace({ business: business.data, locations: locations.data, lists: lists.data })
          setError(false)
        }
      } catch {
        if (!controller.signal.aborted) setError(true)
      } finally {
        if (!controller.signal.aborted) setSettledVersion(version)
      }
    }
    void load()
    return () => controller.abort()
  }, [businessId, version])

  useEffect(() => {
    const client = supabase
    if (!client) return
    let timer: ReturnType<typeof setTimeout>
    const invalidate = () => {
      clearTimeout(timer)
      timer = setTimeout(refresh, 180)
    }
    const channel = client.channel('workspace-' + businessId + '-' + crypto.randomUUID())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'locations', filter: 'business_id=eq.' + businessId }, invalidate)
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'locations' }, invalidate)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'lists' }, invalidate)
      .subscribe(status => { if (status === 'SUBSCRIBED') invalidate() })
    const poll = setInterval(() => { if (!document.hidden) invalidate() }, 45000)
    return () => {
      clearTimeout(timer)
      clearInterval(poll)
      void client.removeChannel(channel)
    }
  }, [businessId, refresh])

  return { workspace, error, refresh, loading: settledVersion !== version }
}

const entryColumns = 'id,list_id,location_id,guest_name,guest_email,guest_phone,ticket_number,party_size,area_tag,status,created_at,scheduled_for,called_at,completed_at'
const activeStatuses = '(waiting,called,ready,serving,checked_in,confirmed,pending)'

export function useOperationalEntries(locationId: string, start: string, end: string, today: string) {
  const [result, setResult] = useState<{ key: string; entries: OperationalEntry[]; error: boolean }>()
  const [live, setLive] = useState(false)
  const [version, setVersion] = useState(0)
  const refresh = useCallback(() => setVersion(current => current + 1), [])
  const key = [locationId, start, end, today].join(':')
  const last = useRef<{ key: string; entries: OperationalEntry[] } | undefined>(undefined)

  useEffect(() => {
    const client = supabase
    if (!client || !locationId) return
    const controller = new AbortController()
    function rangeConditions(first: string, last: string) {
      const from = shiftDay(first, -1) + 'T00:00:00Z'
      const until = shiftDay(last, 2) + 'T00:00:00Z'
      return [
        'and(scheduled_for.is.null,created_at.gte.' + from + ',created_at.lt.' + until + ')',
        'and(scheduled_for.gte.' + from + ',scheduled_for.lt.' + until + ')',
      ]
    }
    const conditions = [
      'status.in.' + activeStatuses,
      ...rangeConditions(start, end),
      ...(today < start || today > end ? rangeConditions(today, today) : []),
    ].join(',')

    async function load() {
      if (!client || !locationId) return
      const rows: OperationalEntry[] = []
      try {
        const pageSize = 500
        for (let offset = 0; !controller.signal.aborted; offset += pageSize) {
          const { data, error } = await client.from('entries').select(entryColumns).eq('location_id', locationId)
            .or(conditions).order('created_at').order('id').range(offset, offset + pageSize - 1).abortSignal(controller.signal)
          if (error) throw error
          rows.push(...data)
          if (data.length < pageSize) break
        }
        if (controller.signal.aborted) return
        last.current = { key, entries: rows }
        setResult({ key, entries: rows, error: false })
      } catch {
        if (!controller.signal.aborted) setResult({ key, entries: last.current?.key === key ? last.current.entries : [], error: true })
      }
    }

    void load()
    return () => controller.abort()
  }, [locationId, start, end, today, key, version])

  useEffect(() => {
    const client = supabase
    if (!client || !locationId) return
    let timer: ReturnType<typeof setTimeout>
    let closed = false
    setLive(false)
    const invalidate = () => {
      clearTimeout(timer)
      timer = setTimeout(refresh, 180)
    }
    const channel = client.channel('entries-' + locationId + '-' + crypto.randomUUID())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'entries', filter: 'location_id=eq.' + locationId }, invalidate)
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'entries' }, invalidate)
      .subscribe(status => {
        if (closed) return
        setLive(status === 'SUBSCRIBED')
        if (status === 'SUBSCRIBED') invalidate()
      })
    const poll = setInterval(() => { if (!document.hidden) invalidate() }, 30000)
    window.addEventListener('focus', invalidate)
    return () => {
      closed = true
      clearTimeout(timer)
      clearInterval(poll)
      window.removeEventListener('focus', invalidate)
      void client.removeChannel(channel)
    }
  }, [locationId, refresh])

  return { entries: result?.key === key ? result.entries : undefined, error: result?.key === key && result.error, live, refresh }
}
