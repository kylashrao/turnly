import { ArrowRight, CalendarDays, Clock3, ListOrdered, Maximize, PackageCheck, Ticket, UsersRound } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { GuestBrand, GuestFrame, GuestLanguage, GuestLinks, LocationAddress } from '../components/GuestControls'
import { GuestJoinDrawer, type JoinedGuest } from '../components/GuestJoinDrawer'
import { useGuestSnapshot } from '../hooks/useGuestSnapshot'
import type { Preferences } from '../hooks/usePreferences'
import { guestMessages, joinPath, type GuestList, type GuestLocation, type GuestMessages } from '../lib/guest'

const kinds = [
  { id: 'queue', Icon: ListOrdered }, { id: 'reservation', Icon: CalendarDays },
  { id: 'pickup', Icon: PackageCheck }, { id: 'guest', Icon: UsersRound },
] as const

export function PublicLocationPage({ mode, preferences }: { mode: 'join' | 'kiosk' | 'tv'; preferences: Preferences }) {
  const { locationSlug, businessSlug } = useParams()
  return <LocationDisplay key={[mode, businessSlug, locationSlug].join(':')} mode={mode} preferences={preferences}
    businessSlug={businessSlug} locationSlug={locationSlug} />
}

function LocationDisplay({ mode, preferences, businessSlug, locationSlug }: {
  mode: 'join' | 'kiosk' | 'tv'; preferences: Preferences; businessSlug?: string; locationSlug?: string
}) {
  const navigate = useNavigate()
  const text = guestMessages(preferences.language)
  const { data: location, failed, refresh } = useGuestSnapshot<GuestLocation>('turnly_guest_location', JSON.stringify({
    business_slug: businessSlug ?? null, location_slug: locationSlug, display_mode: mode,
  }))
  const [selected, setSelected] = useState<string>()
  const [issued, setIssued] = useState<JoinedGuest>()
  const [remaining, setRemaining] = useState(8)

  useEffect(() => {
    if (!issued || mode !== 'kiosk') return
    const deadline = Date.now() + 8000
    const reset = setTimeout(() => { setIssued(undefined); setRemaining(8) }, 8000)
    const timer = setInterval(() => setRemaining(Math.max(1, Math.ceil((deadline - Date.now()) / 1000))), 250)
    return () => { clearTimeout(reset); clearInterval(timer) }
  }, [issued, mode])

  if (mode === 'tv' && location) return <Lobby location={location} text={text} failed={Boolean(failed)} />
  const list = location?.lists?.find(item => item.id === selected)

  function joined(result: JoinedGuest) {
    setSelected(undefined)
    if (mode === 'kiosk') {
      setRemaining(8)
      setIssued(result)
      refresh()
    } else {
      void navigate('/ticket/' + encodeURIComponent(result.id), { replace: true })
    }
  }

  return (
    <GuestFrame location={location} mode={mode}>
      <div className="guest-wrapper">
        <header className="guest-topbar">
          <GuestBrand location={location} />
          <div className="guest-topbar-actions">
            <GuestLanguage preferences={preferences} />
            {mode === 'kiosk' && document.fullscreenEnabled && <button className="guest-icon-button" type="button" aria-label="Fullscreen" onClick={() => {
              if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
              else void document.documentElement.requestFullscreen().catch(() => undefined)
            }}><Maximize size={20} aria-hidden="true" /></button>}
          </div>
        </header>
        {failed && <div className="guest-error" role="alert"><span>{text.error}</span><button className="guest-button" type="button" onClick={refresh}>{text.continue}</button></div>}
        {!location ? <div className="guest-hero"><h1>{mode === 'tv' ? text.nowCalling : text.checkin}</h1>
          {!failed && <p role="status">{location === null ? text.unavailable : text.loading}</p>}</div>
          : issued && mode === 'kiosk' ? (
            <section className="guest-kiosk-pass" role="status">
              <Ticket size={39} aria-hidden="true" />
              <h1>{text.ticket}</h1><strong>#{issued.number}</strong>
              <button className="guest-button guest-primary" type="button" onClick={() => { setIssued(undefined); setRemaining(8) }}>
                {text.startAgain} · {remaining}s
              </button>
            </section>
          ) : (
            <>
              <section className="guest-hero">
                <span className="guest-eyebrow"><span />{text.welcome}</span>
                <h1>{location.name}</h1>
                <LocationAddress location={location} />
                {location.welcome && <p>{location.welcome}</p>}
              </section>
              {location.full ? <p className="guest-paused" role="status">{text.full}</p> : !location.lists?.length
                ? <p className="guest-paused" role="status">{text.unavailable}</p> : (
                  <div className="guest-groups">
                    {kinds.map(({ id, Icon }) => {
                      const lists = location.lists?.filter(item => item.kind === id)
                      if (!lists?.length) return null
                      return (
                        <section className="guest-group" key={id}>
                          <h2><span><Icon size={20} aria-hidden="true" /></span>{text[id]}</h2>
                          {lists.map((item: GuestList) => (
                            <button type="button" className="guest-list-button" key={item.id} onClick={() => setSelected(item.id)}>
                              <span>{item.name}</span>
                              {id === 'queue' && <span className="guest-wait-badge" aria-label={text.wait + ': ' + item.wait + ' ' + text.minutes}>
                                <Clock3 size={15} aria-hidden="true" />{item.wait} {text.minutes}
                              </span>}
                              <ArrowRight size={18} aria-hidden="true" />
                            </button>
                          ))}
                        </section>
                      )
                    })}
                  </div>
                )}
              {mode === 'join' && <GuestLinks location={location} text={text} />}
              {list && !location.full && <GuestJoinDrawer key={list.id} list={list} location={location} text={text}
                language={preferences.language} kiosk={mode === 'kiosk'} close={() => setSelected(undefined)} joined={joined} />}
            </>
          )}
      </div>
    </GuestFrame>
  )
}

function Lobby({ location, text, failed }: { location: GuestLocation; text: GuestMessages; failed: boolean }) {
  const qrUrl = new URL(joinPath(location.business_slug, location.slug), window.location.origin).href
  return (
    <GuestFrame location={location} mode="tv">
      <div className="lobby-wrapper">
        <header className="lobby-topbar"><GuestBrand location={location} /><p>{location.name}</p></header>
        {failed && <p className="guest-error" role="alert">{text.error}</p>}
        <div className="lobby-grid">
          <section className="lobby-calling" aria-live="polite">
            <h1>{location.heading || text.nowCalling}</h1>
            <strong>{location.calling ? '#' + location.calling.number : '—'}</strong>
            {location.calling && <p>{location.calling.name} {location.calling.area && <span>{location.calling.area}</span>}</p>}
          </section>
          <section className="lobby-next">
            <h2>{text.next}</h2>
            <ul>{location.next?.map(entry => <li key={entry.number}><strong>#{entry.number}</strong><span>{entry.name}</span>{entry.area && <small>{entry.area}</small>}</li>)}</ul>
            {!location.next?.length && <p>—</p>}
          </section>
          <div className="lobby-footer">
            <div><Clock3 size={25} aria-hidden="true" /><span>{text.wait}</span><strong>{location.wait ?? 0} {text.minutes}</strong></div>
            <a href={qrUrl} aria-label={text.scan}><QRCodeSVG value={qrUrl} size={144} marginSize={4} aria-hidden="true" /><span>{text.scan}</span></a>
          </div>
        </div>
      </div>
    </GuestFrame>
  )
}
