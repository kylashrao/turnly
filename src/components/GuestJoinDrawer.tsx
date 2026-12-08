import { ArrowRight } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { Modal } from './OperationsControls'
import { PartyStepper } from './GuestControls'
import type { GuestList, GuestLocation, GuestMessages } from '../lib/guest'
import { supabase } from '../lib/supabase'

const countryCodes = [
  ['IN', '+91'], ['US', '+1'], ['GB', '+44'], ['ES', '+34'], ['PT', '+351'], ['BR', '+55'],
  ['DE', '+49'], ['FR', '+33'], ['IT', '+39'], ['JP', '+81'], ['KR', '+82'], ['AU', '+61'],
  ['NZ', '+64'], ['MX', '+52'], ['AR', '+54'], ['CO', '+57'], ['CL', '+56'], ['PE', '+51'],
  ['NL', '+31'], ['BE', '+32'], ['CH', '+41'], ['AT', '+43'], ['SE', '+46'], ['NO', '+47'],
  ['DK', '+45'], ['FI', '+358'], ['IE', '+353'], ['PL', '+48'], ['SG', '+65'], ['MY', '+60'],
  ['ID', '+62'], ['TH', '+66'], ['VN', '+84'], ['PH', '+63'], ['CN', '+86'], ['HK', '+852'],
  ['TW', '+886'], ['AE', '+971'], ['SA', '+966'], ['ZA', '+27'], ['NG', '+234'], ['KE', '+254'],
  ['EG', '+20'], ['BD', '+880'], ['PK', '+92'], ['LK', '+94'], ['NP', '+977'],
] as const

export interface JoinedGuest { id: string; number: number }

export function GuestJoinDrawer({ location, list, text, language, kiosk, close, joined }: {
  location: GuestLocation; list: GuestList; text: GuestMessages; language: string; kiosk: boolean
  close: () => void; joined: (result: JoinedGuest) => void
}) {
  const requestId = useRef(crypto.randomUUID())
  const lock = useRef(false)
  const [party, setParty] = useState(1)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const displayNames = new Intl.DisplayNames([language], { type: 'region' })

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (lock.current || !supabase) return
    const form = new FormData(event.currentTarget)
    const rawPhone = String(form.get('phone') ?? '').trim()
    const digits = rawPhone.replace(/\D/g, '')
    const phone = rawPhone.startsWith('+') ? '+' + digits : digits ? String(form.get('countryCode')) + digits : null
    if ((!kiosk && !phone) || (phone && !/^\+[1-9]\d{6,14}$/.test(phone))) {
      setError(true)
      return
    }
    lock.current = true
    setBusy(true)
    setError(false)
    try {
      const { data, error: submitError } = await supabase.rpc('turnly_guest_join', {
        business_slug: location.business_slug, location_slug: location.slug,
        list_id_value: list.id, request_id: requestId.current,
        details: {
          name: String(form.get('name') ?? '').trim(),
          phone,
          email: String(form.get('email') ?? '').trim() || null,
          service_id: form.get('service') || null,
          scheduled_local: form.get('scheduled') || null,
          party_size: party,
          kiosk,
        },
      })
      if (submitError || !data?.id || typeof data.number !== 'number') throw submitError ?? new Error('Missing ticket')
      joined(data as JoinedGuest)
    } catch {
      setError(true)
      lock.current = false
      setBusy(false)
    }
  }

  return (
    <Modal title={list.name} closeLabel={text.back} close={() => { if (!lock.current) close() }}>
      <form className="guest-form" onSubmit={submit}>
        {error && <p role="alert" className="guest-error">{text.error}</p>}
        <label>{text.name}<input autoComplete={kiosk ? 'off' : 'name'} name="name" maxLength={120} required /></label>
        <div className="guest-phone">
          <label>{text.countryCode}<select name="countryCode" defaultValue="+91" aria-label={text.countryCode}>
            {countryCodes.map(([region, prefix]) => <option key={region} value={prefix}>{prefix} · {displayNames.of(region)}</option>)}
          </select></label>
          <label>{text.phone}{kiosk && <small>{text.optional}</small>}<input name="phone" type="tel" inputMode="tel" autoComplete={kiosk ? 'off' : 'tel-national'}
            required={!kiosk} maxLength={28} /></label>
        </div>
        <label>{text.email} <small>{text.optional}</small><input name="email" type="email" autoComplete={kiosk ? 'off' : 'email'} maxLength={254} /></label>
        {list.kind !== 'pickup' && <PartyStepper text={text.party} value={party} change={setParty} />}
        {!!location.services?.length && <label>{text.service} <small>{text.optional}</small>
          <select name="service" aria-label={text.service}><option value="">{text.noPreference}</option>
            {location.services.map(service => <option key={service.id} value={service.id}>
              {service.name}{service.duration ? ' · ' + service.duration + ' ' + text.minutes : ''}
            </option>)}
          </select></label>}
        {list.kind === 'reservation' && <label>{text.appointment} ({location.timezone})<input name="scheduled" type="datetime-local" required /></label>}
        <button className="guest-button guest-primary" disabled={busy || location.full}>{busy ? text.loading : text.checkin}<ArrowRight size={18} aria-hidden="true" /></button>
      </form>
    </Modal>
  )
}
