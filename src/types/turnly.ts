export interface Business {
  id: string
  name: string
  slug: string
  brandColor?: string
  createdAt: string
}

export interface Location {
  id: string
  businessId: string
  name: string
  address?: string
  timeZone: string
}

export interface StaffMember {
  id: string
  businessId: string
  userId?: string
  locationId?: string
  name: string
  role: 'owner' | 'manager' | 'agent'
}

export interface Service {
  id: string
  businessId: string
  name: string
  durationMinutes?: number
  active: boolean
}

export interface List {
  id: string
  locationId: string
  serviceId?: string
  name: string
  status: 'open' | 'paused' | 'closed'
}

export interface Customer {
  id: string
  businessId: string
  name: string
  email?: string
  phone?: string
}

export interface Entry {
  id: string
  listId: string
  customerId: string
  staffMemberId?: string
  status: 'waiting' | 'called' | 'serving' | 'completed' | 'cancelled' | 'no_show'
  joinedAt: string
  calledAt?: string
  completedAt?: string
}

export interface NotificationLog {
  id: string
  entryId: string
  channel: 'sms' | 'email'
  status: 'pending' | 'sent' | 'failed'
  createdAt: string
  sentAt?: string
}

export interface FeedbackItem {
  id: string
  entryId: string
  rating: 1 | 2 | 3 | 4 | 5
  comment?: string
  createdAt: string
}
