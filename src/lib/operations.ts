import { supabase } from './supabase'
import type { OperationalEntry, OperationalList } from '../types/operations'

export const listOptions = [
  { type: 'waitlist', label: 'Create queue', name: 'Queue' },
  { type: 'pickup', label: 'Create order list', name: 'Pickup' },
  { type: 'reservations', label: 'Create a reservation list', name: 'Reservations' },
  { type: 'guest_list', label: 'Create guest list', name: 'Guest list' },
] as const

export const statusLabels = { waiting: 'Waiting', showed: 'Showed', no_show: 'No show', cancelled: 'Cancelled' } as const
export type EntryStatus = keyof typeof statusLabels
export type EntryAction = 'call' | 'ready' | 'showed' | 'no_show' | 'cancelled'
export const views = ['Columns', 'List', 'Day', 'Week', 'Month'] as const
export type BoardView = typeof views[number]

export function entryStatus(status: string): EntryStatus {
  if (['showed', 'served', 'completed', 'seated', 'collected'].includes(status)) return 'showed'
  if (['no_show', 'no-show', 'noshow'].includes(status)) return 'no_show'
  if (['cancelled', 'canceled'].includes(status)) return 'cancelled'
  return 'waiting'
}

export function isReservation(list: OperationalList) {
  return ['reservation', 'reservations', 'booking', 'bookings'].includes(list.list_type)
}

export function isPickup(list: OperationalList) {
  return ['pickup', 'pickup_order', 'pickup_orders', 'order', 'orders'].includes(list.list_type)
}

export function listPath(list: OperationalList) {
  return (isReservation(list) ? '/bookings/' : '/lists/') + list.id
}

export function addLabel(list: OperationalList) {
  if (isReservation(list)) return 'Add reservation'
  if (isPickup(list)) return 'Add order'
  return ['guestlist', 'guest_list'].includes(list.list_type) ? 'Add guest' : 'Add to queue'
}

const dateFormatters = new Map<string, Intl.DateTimeFormat>()

export function dateKey(date: Date | string, timezone: string) {
  let formatter = dateFormatters.get(timezone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', { timeZone: timezone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' })
    dateFormatters.set(timezone, formatter)
  }
  const parts = formatter.formatToParts(new Date(date))
  return ['year', 'month', 'day'].map(unit => parts.find(part => part.type === unit)?.value).join('-')
}

export function dayDate(day: string) {
  return new Date(day + 'T12:00:00Z')
}

export function shiftDay(day: string, amount: number) {
  const date = dayDate(day)
  date.setUTCDate(date.getUTCDate() + amount)
  return date.toISOString().slice(0, 10)
}

export function dateRange(day: string, view: BoardView) {
  const date = dayDate(day)
  if (view === 'Week') {
    const start = shiftDay(day, -((date.getUTCDay() + 6) % 7))
    return { start, end: shiftDay(start, 6) }
  }
  if (view === 'Month') {
    const start = day.slice(0, 7) + '-01'
    date.setUTCMonth(date.getUTCMonth() + 1, 0)
    return { start, end: date.toISOString().slice(0, 10) }
  }
  return { start: day, end: day }
}

export function stepDate(day: string, view: BoardView, direction: number) {
  if (view === 'Month') {
    const date = dayDate(day.slice(0, 7) + '-01')
    date.setUTCMonth(date.getUTCMonth() + direction)
    return date.toISOString().slice(0, 10)
  }
  return shiftDay(day, direction * (view === 'Week' ? 7 : 1))
}

export function visitTime(entry: OperationalEntry) {
  return entry.scheduled_for ?? entry.created_at
}

export function waitMinutes(entry: OperationalEntry, now: number) {
  const end = entry.called_at ?? entry.completed_at
  return Math.max(0, Math.floor(((end ? Date.parse(end) : now) - Date.parse(visitTime(entry))) / 60000))
}

export async function operation<T = string>(action: string, details: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new Error('Supabase is unavailable.')
  const { data, error } = await supabase.rpc('turnly_operate', { operation: action, details })
  if (error) throw error
  return data as T
}

export function publicLocationPath(kind: 'check-in' | 'kiosk' | 'tv', slug: string) {
  return '/' + kind + '/' + encodeURIComponent(slug)
}
