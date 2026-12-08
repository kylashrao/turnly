import { supabase } from './supabase'

export const settingsTabs = [
  ['business', 'Business'], ['staff', 'Staff users'], ['billing', 'Billing'],
  ['integrations', 'Integrations'], ['services', 'Services'],
] as const

export interface BusinessSettings {
  name: string
  slug: string
  country: string | null
  category: string | null
  brand_color: string | null
  logo_url: string | null
  currency: string
  time_format: string
}

export interface StaffUser {
  id: string
  full_name: string
  email: string
  role: string
  status: 'Active' | 'Invited'
}

export interface ServiceCategory {
  id: string
  name: string
  is_active: boolean
}

export interface WorkspaceService extends ServiceCategory {
  location_id: string
  category_id: string | null
  duration_minutes: number
}

export interface BillingData {
  plan: string | null
  trial_ends_at: string | null
  allowances: { label: string; usage: number; limit: number | null; unlimited?: boolean; remaining?: boolean }[]
  payments: { id: string; kind: 'payment' | 'plan_request' | 'credit_request'; created_at: string; description: string; status: string; amount: number | null; currency: string }[]
}

export interface CustomerSummary {
  id: string
  full_name: string
  phone: string | null
  email: string | null
  notes: string | null
  total_visits: number
  last_visit_at: string | null
}

export interface CustomerVisit {
  id: string
  location: string
  list: string
  kind: string
  status: string
  visit_at: string
  ticket_number: number | null
}

export interface AnalyticsData {
  total: number
  average_wait: number | null
  hours: number[]
  weekdays: { day: number; wait: number | null; visitors: number }[]
  funnel: { joined: number; notified: number; served: number; walk_away: number; not_served: number }
}

export const plans = [
  { name: 'Starter', subtitle: 'For a single front desk.', features: ['Waitlists', 'Guest check-in'] },
  { name: 'Growth', subtitle: 'For teams with several guest workflows.', features: ['Reservations and pickup', 'Workflow integrations'] },
  { name: 'Pro', subtitle: 'For teams with advanced integration needs.', features: ['API and webhooks', 'AI assistant integrations'] },
] as const

export async function workspaceAdmin<T>(businessId: string, action: string, details: Record<string, unknown> = {}, signal?: AbortSignal): Promise<T> {
  if (!supabase) throw new Error('Workspace services are unavailable.')
  const query = supabase.rpc('turnly_workspace_admin', { business_id_value: businessId, action, details })
  const { data, error } = await (signal ? query.abortSignal(signal) : query)
  if (error?.code === '23505') throw new Error('That value is already in use. Choose a different one.')
  if (error?.code === '22023') throw new Error(error.message)
  if (error) throw new Error('We couldn’t complete that request. Try again.')
  return data as T
}

export function formatWorkspaceDate(value: string | null, timezone?: string, hour12?: boolean) {
  return value ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone, hour12 }).format(new Date(value)) : '—'
}
