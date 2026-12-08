export interface LocationSettings {
  hours?: string
  brand_color?: string
  contact_email?: string
  phone?: string
  website?: string
  menu_url?: string
  checkin_enabled?: boolean
  checkin_message?: string
  tv_enabled?: boolean
  tv_heading?: string
  marked_full?: boolean
}

export interface OperationalLocation {
  id: string
  business_id: string
  name: string
  slug: string
  address: string | null
  city: string | null
  timezone: string
  capacity: number | null
  current_occupancy: number | null
  served_at_once: number | null
  default_service_minutes: number | null
  turnly_settings: LocationSettings | null
}

export interface OperationalList {
  id: string
  location_id: string
  name: string
  list_type: string
  is_active: boolean
}

export interface OperationalEntry {
  id: string
  list_id: string
  location_id: string
  guest_name: string
  guest_email: string | null
  guest_phone: string | null
  ticket_number: number
  party_size: number | null
  area_tag: string | null
  status: string
  created_at: string
  scheduled_for: string | null
  called_at: string | null
  completed_at: string | null
}

export interface OperationalBusiness {
  id: string
  name: string
  slug: string
  time_format: string | null
  trial_ends_at: string | null
  messaging_credits: number | null
  turnly_plan_name: string | null
  turnly_credit_allowance: number | null
}

export interface OperationalCustomer {
  id: string
  full_name: string
  email: string | null
  phone: string | null
}
