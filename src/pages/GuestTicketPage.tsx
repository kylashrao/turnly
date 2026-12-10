import { ArrowLeft, Bell, CircleCheck, Clock3, Ticket, Volume2 } from 'lucide-react'
import { useRef, useState, type CSSProperties } from 'react'
import { Link, useParams } from 'react-router-dom'
import { GuestBrand, GuestFrame, GuestLanguage, GuestLinks, LocationAddress } from '../components/GuestControls'
import { Modal } from '../components/OperationsControls'
import { useGuestSnapshot } from '../hooks/useGuestSnapshot'
import { useTicketChime } from '../hooks/useTicketChime'
import type { Preferences } from '../hooks/usePreferences'
import { guestMessages, joinPath, type GuestTicket } from '../lib/guest'
import { supabase } from '../lib/supabase'

const channels: Record<string, string> = { whatsapp: 'WhatsApp', sms: 'SMS', email: 'Email' }
const terminalStatuses = ['showed', 'completed', 'served', 'seated', 'collected', 'no_show', 'no-show', 'noshow']

export function GuestTicketPage({ preferences }: { preferences: Preferences }) {
  const { entryId } = useParams()
  return <GuestTicketPass key={entryId} entryId={entryId} preferences={preferences} />
}

function GuestTicketPass({ entryId, preferences }: { entryId?: string; preferences: Preferences }) {
  const key = entryId && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(entryId) ? entryId : undefined
  const { data: ticket, failed, refresh } = useGuestSnapshot<GuestTicket>(
    'turnly_guest_ticket', JSON.stringify({ entry_id_value: key ?? null }), key,
  )
  const text = guestMessages(preferences.language)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [left, setLeft] = useState(false)
  const lock = useRef(false)
  const location = ticket?.location
  const turn = ticket ? ['called', 'notified', 'ready'].includes(ticket.status) && !left : false
  const cancelled = left || Boolean(ticket && ['cancelled', 'canceled'].includes(ticket.status))
  const finished = Boolean(ticket && terminalStatuses.includes(ticket.status))
  const soundActive = Boolean(location && ticket && !cancelled && !finished && ticket.status !== 'serving')
  const sound = useTicketChime(turn)
  const notificationChannels = ticket?.notifications?.map(channel => channels[channel.toLowerCase()]).filter(Boolean) ?? []
  const ringProgress = ticket ? Math.max(7, Math.min(100, Math.round(100 * (1 - ticket.ahead / Math.max(ticket.initial_ahead + 1, ticket.ahead + 1))))) : 0
  const appointment = ticket?.scheduled && Date.parse(ticket.scheduled) > Date.now() && location
    ? new Intl.DateTimeFormat(preferences.language, {
        month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: location.timezone,
      }).format(new Date(ticket.scheduled))
    : undefined

  async function leave() {
    if (!supabase || !key || lock.current) return
    lock.current = true
    setBusy(true)
    setError(false)
    try {
      const { data, error: leaveError } = await supabase.rpc('turnly_guest_leave', { entry_id_value: key })
      if (leaveError || data !== true) throw leaveError ?? new Error('Ticket has already been resolved')
      setLeft(true)
      setConfirm(false)
      refresh()
    } catch {
      setError(true)
      refresh()
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  return (
    <GuestFrame location={location} mode="ticket">
      <div className="guest-wrapper">
        <header className="guest-topbar"><GuestBrand location={location} /><GuestLanguage preferences={preferences} /></header>
        {failed && <div className="guest-error" role="alert"><span>{text.error}</span><button className="guest-button" onClick={refresh}>{text.continue}</button></div>}
        {!ticket || !location ? (
          <section className="guest-hero"><h1>{text.ticket}</h1>
            {!failed && <p role="status">{!key || ticket === null ? text.unavailable : text.loading}</p>}</section>
        ) : (
          <>
            <section className="guest-pass" data-turn={turn}>
              <header>
                <div className="guest-pass-title"><Ticket size={20} aria-hidden="true" /><h1>{text.ticket}</h1></div>
                <p>{location.name} · {ticket.list}</p>
                <LocationAddress location={location} />
              </header>
              <strong className="guest-pass-number">#{ticket.number}</strong>
              <div className="guest-pass-status" aria-live="polite">
                {turn ? <div className="guest-turn"><CircleCheck size={30} aria-hidden="true" /><div><h2>{text.turn}</h2><p>{text.counter}</p></div></div>
                  : cancelled || finished ? <p className="guest-pass-ended">{cancelled ? text.left : text.complete}</p>
                  : appointment ? <div className="guest-pass-wait"><span>{text.appointment}</span><strong>{appointment}</strong></div>
                  : <div className="guest-pass-metrics">
                    <div className="guest-position">
                      <div className="guest-ring" style={{ '--ring-progress': ringProgress + '%' } as CSSProperties}><strong>{ticket.ahead}</strong></div>
                      <span>{text.ahead}</span>
                    </div>
                    <div className="guest-pass-wait"><Clock3 size={21} aria-hidden="true" /><span>{text.wait}</span><strong>{ticket.wait} {text.minutes}</strong></div>
                  </div>}
              </div>
              {!cancelled && !finished && <p className="guest-notification"><Bell size={18} aria-hidden="true" />
                {notificationChannels.length ? text.notify.replace('{channels}', notificationChannels.join(' / ')) : text.keepOpen}
              </p>}
              {soundActive && sound === 'locked' && (
                <button type="button" className="guest-button guest-ticket-sound"><Volume2 size={16} aria-hidden="true" />{text.enableSound}</button>
              )}
              {soundActive && sound === 'unavailable' && <p className="guest-notification">{text.soundUnavailable}</p>}
              {!cancelled && !finished && ticket.status !== 'serving' && (
                <button type="button" className="guest-button guest-leave" onClick={() => { setError(false); setConfirm(true) }}>{text.leave}</button>
              )}
            </section>
            <GuestLinks location={location} text={text} />
            <Link className="guest-back" to={joinPath(location.business_slug, location.slug)}><ArrowLeft size={16} aria-hidden="true" />{text.back}</Link>
          </>
        )}
      </div>
      {confirm && <Modal title={text.leave} closeLabel={text.back} close={() => { if (!lock.current) setConfirm(false) }}>
        <div className="guest-confirm">
          <p>{text.confirmLeave}</p>{error && <p className="guest-error" role="alert">{text.error}</p>}
          <div><button type="button" className="guest-button" disabled={busy} onClick={() => setConfirm(false)}>{text.stay}</button>
            <button type="button" className="guest-button guest-primary" disabled={busy} onClick={leave}>{busy ? text.loading : text.leave}</button></div>
        </div>
      </Modal>}
    </GuestFrame>
  )
}

