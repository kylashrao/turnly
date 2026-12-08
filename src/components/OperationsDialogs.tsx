import { Download, Minus, Plus } from 'lucide-react'
import { QRCodeCanvas } from 'qrcode.react'
import { useRef, useState, type FormEvent } from 'react'
import { addLabel, dateKey, isReservation, listOptions, operation } from '../lib/operations'
import { joinPath } from '../lib/guest'
import { timezones } from '../lib/onboarding'
import { supabase } from '../lib/supabase'
import type { OperationalList, OperationalLocation } from '../types/operations'
import { Modal } from './OperationsControls'

const sections = ['General', 'Working hours', 'Location capacity', 'Branding', 'Contact & links', 'Check-in', 'TV display'] as const
export type EditSection = typeof sections[number]
type ListOption = typeof listOptions[number]

export type OperationsDialog =
  | { type: 'add-location' }
  | { type: 'feedback' }
  | { type: 'qr' }
  | { type: 'edit'; section: EditSection }
  | { type: 'create-list'; option: ListOption }
  | { type: 'add-entry'; list: OperationalList; day: string }

function LocationBasics({ location }: { location?: OperationalLocation }) {
  const timezone = location?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  const zones = timezones.includes(timezone) ? timezones : [timezone, ...timezones]
  return (
    <>
      <label>Location name<input name="name" required maxLength={120} defaultValue={location?.name} /></label>
      <label>Address<input name="address" maxLength={240} defaultValue={location?.address ?? ''} /></label>
      <div className="ops-form-grid">
        <label>City<input name="city" maxLength={120} defaultValue={location?.city ?? ''} /></label>
        <label>Timezone<select name="timezone" defaultValue={timezone}>{zones.map(zone => <option key={zone}>{zone}</option>)}</select></label>
      </div>
    </>
  )
}

function EditFields({ section, location }: { section: EditSection; location: OperationalLocation }) {
  const settings = location.turnly_settings ?? {}
  switch (section) {
    case 'General': return <LocationBasics location={location} />
    case 'Working hours': return <label>Working hours<textarea name="hours" rows={5} maxLength={2000} defaultValue={settings.hours ?? ''} placeholder="Monday–Friday, 9:00–17:00" /></label>
    case 'Location capacity': return (
      <div className="ops-form-grid">
        <label>Capacity<input type="number" name="capacity" min="0" max="100000" defaultValue={location.capacity ?? 0} required /></label>
        <label>Current occupancy<input type="number" name="current_occupancy" min="0" max="100000" defaultValue={location.current_occupancy ?? 0} required /></label>
        <label>Served at a time<input type="number" name="served_at_once" min="1" max="100000" defaultValue={location.served_at_once || 1} required /></label>
        <label>Service duration (minutes)<input type="number" name="default_service_minutes" min="1" max="1440" defaultValue={location.default_service_minutes || 15} required /></label>
      </div>
    )
    case 'Branding': return <label>Brand color<input type="color" name="brand_color" defaultValue={settings.brand_color ?? '#d97706'} /></label>
    case 'Contact & links': return <>
      <label>Email<input type="email" name="contact_email" defaultValue={settings.contact_email ?? ''} /></label>
      <label>Phone<input type="tel" name="phone" defaultValue={settings.phone ?? ''} /></label>
      <label>Website<input type="url" name="website" defaultValue={settings.website ?? ''} /></label>
      <label>Menu URL<input type="url" name="menu_url" defaultValue={settings.menu_url ?? ''} /></label>
    </>
    case 'Check-in': return <>
      <label className="ops-checkbox"><input type="checkbox" name="checkin_enabled" defaultChecked={settings.checkin_enabled} /> Enable public check-in and kiosk</label>
      <label>Welcome message<textarea name="checkin_message" maxLength={500} defaultValue={settings.checkin_message ?? ''} /></label>
    </>
    case 'TV display': return <>
      <label className="ops-checkbox"><input type="checkbox" name="tv_enabled" defaultChecked={settings.tv_enabled} /> Enable public TV display</label>
      <label>Display heading<input name="tv_heading" maxLength={120} defaultValue={settings.tv_heading ?? ''} /></label>
    </>
  }
}

export function OperationsDialogs({ dialog, location, businessId, businessSlug, close, saved }: {
  dialog: OperationsDialog
  location?: OperationalLocation
  businessId: string
  businessSlug: string
  close: () => void
  saved: (operation: string, result: string) => void
}) {
  const [section, setSection] = useState<EditSection>(dialog.type === 'edit' ? dialog.section : 'General')
  const [partySize, setPartySize] = useState(1)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const checkin = location ? new URL(joinPath(businessSlug, location.slug), window.location.origin).href : ''
  const title = dialog.type === 'add-location' ? 'Add location'
    : dialog.type === 'feedback' ? 'Submit feedback'
    : dialog.type === 'qr' ? 'Check-in QR code'
    : dialog.type === 'edit' ? 'Edit location'
    : dialog.type === 'create-list' ? dialog.option.label : addLabel(dialog.list)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const fields = new FormData(event.currentTarget)
    const values = Object.fromEntries(fields)
    const details: Record<string, unknown> = { ...values, location_id: location?.id, business_id: businessId }
    let action: string
    switch (dialog.type) {
      case 'add-location': action = 'add_location'; break
      case 'feedback': action = 'feedback'; break
      case 'create-list': action = 'create_list'; details.type = dialog.option.type; break
      case 'add-entry':
        action = 'add_entry'
        details.list_id = dialog.list.id
        details.party_size = partySize
        break
      case 'edit':
        action = 'edit_location'
        details.section = section
        details.settings = { ...values, checkin_enabled: fields.has('checkin_enabled'), tv_enabled: fields.has('tv_enabled') }
        break
      default: return
    }
    setPending(true)
    setError('')
    try {
      if (dialog.type === 'edit' && section === 'Contact & links') {
        if (!supabase || !location) throw new Error('Location unavailable')
        const { data, error: linkError } = await supabase.rpc('turnly_guest_links', { location_id_value: location.id, details: values })
        if (linkError || data !== true) throw linkError ?? new Error('Location unavailable')
        saved(action, '')
        return
      }
      const result = await operation(action, details)
      saved(action, result)
    } catch {
      setError('We couldn’t save your changes. Check the details and try again.')
      setPending(false)
    }
  }

  return (
    <Modal title={title} close={() => { if (!pending) close() }}>
      {dialog.type === 'qr' ? (
        <div className="ops-qr">
          <QRCodeCanvas ref={canvas} value={checkin} size={224} marginSize={4} />
          <a href={checkin} target="_blank" rel="noopener noreferrer">{checkin}</a>
          <button type="button" className="ops-button ops-primary" onClick={() => {
            const url = canvas.current?.toDataURL('image/png')
            if (!url) return
            const link = document.createElement('a')
            link.href = url
            link.download = 'turnly-check-in.png'
            link.click()
          }}><Download size={16} /> Download QR code</button>
        </div>
      ) : (
        <form className="ops-form" onSubmit={submit}>
          {error && <div className="ops-error" role="alert">{error}</div>}
          {dialog.type === 'edit' && location && (
            <>
              <div className="ops-edit-tabs" aria-label="Location settings sections">
                {sections.map(item => <button type="button" key={item} aria-pressed={section === item} disabled={pending}
                  onClick={() => { setSection(item); setError('') }}>{item}</button>)}
              </div>
              <EditFields key={section} section={section} location={location} />
            </>
          )}
          {dialog.type === 'add-location' && <LocationBasics />}
          {dialog.type === 'feedback' && <label>How can we help?<textarea name="comment" rows={5} required maxLength={2000} /></label>}
          {dialog.type === 'create-list' && <label>List name<input name="name" defaultValue={dialog.option.name} required maxLength={120} /></label>}
          {dialog.type === 'add-entry' && (
            <>
              <label>Guest name<input name="name" autoComplete="name" required maxLength={120} /></label>
              <div className="ops-form-grid">
                <label>Phone<input type="tel" name="phone" autoComplete="tel" maxLength={32} /></label>
                <label>Email<input type="email" name="email" autoComplete="email" maxLength={254} /></label>
              </div>
              <div className="ops-form-grid">
                <div className="ops-party"><span>Party size</span><div>
                  <button type="button" className="ops-icon" aria-label="Decrease party size" disabled={partySize <= 1} onClick={() => setPartySize(n => n - 1)}><Minus size={16} /></button>
                  <output aria-label="Party size">{partySize}</output>
                  <button type="button" className="ops-icon" aria-label="Increase party size" disabled={partySize >= 100} onClick={() => setPartySize(n => n + 1)}><Plus size={16} /></button>
                </div></div>
                <label>Service / area tag<input name="area" maxLength={80} /></label>
              </div>
              <label>Scheduled time ({location?.timezone || 'UTC'})<input type="datetime-local" name="scheduled_local"
                defaultValue={isReservation(dialog.list) || dialog.day !== dateKey(new Date(), location?.timezone || 'UTC')
                  ? dialog.day + 'T12:00' : undefined} required={isReservation(dialog.list)} /></label>
            </>
          )}
          <footer>
            <button type="button" className="ops-button" disabled={pending} onClick={close}>Cancel</button>
            <button type="submit" className="ops-button ops-primary" disabled={pending}>
              {pending ? 'Saving…' : dialog.type === 'feedback' ? 'Submit feedback' : dialog.type === 'add-entry' ? addLabel(dialog.list) : 'Save'}
            </button>
          </footer>
        </form>
      )}
    </Modal>
  )
}
