import { ArrowUpRight, Globe, ListOrdered, MapPin, Minus, Plus } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import type { Preferences } from '../hooks/usePreferences'
import { brandStyle, safeUrl, type GuestLocation, type GuestMessages } from '../lib/guest'
import { languages, type Language } from '../lib/localization'

export function GuestFrame({ location, children, mode = 'join' }: {
  location?: GuestLocation | null; children: ReactNode; mode?: 'join' | 'ticket' | 'kiosk' | 'tv'
}) {
  return <main className={'guest-page guest-' + mode} style={brandStyle(location?.brand_color) as CSSProperties | undefined}>{children}</main>
}

export function GuestBrand({ location }: { location?: GuestLocation | null }) {
  const logo = safeUrl(location?.logo, true)
  return (
    <div className="guest-brand">
      <div className="guest-brand-icon">{logo
        ? <img src={logo} alt="" referrerPolicy="no-referrer" />
        : <ListOrdered size={23} aria-hidden="true" />}</div>
      <span>{location?.business ?? 'Turnly'}</span>
    </div>
  )
}

export function GuestLanguage({ preferences }: { preferences: Preferences }) {
  return (
    <label className="guest-language">
      <Globe size={17} aria-hidden="true" />
      <span className="sr-only">{preferences.messages.language}</span>
      <select value={preferences.language} onChange={event => preferences.update({ language: event.target.value as Language })}>
        {Object.entries(languages).map(([code, language]) => <option key={code} value={code} lang={code} label={code.toUpperCase()} aria-label={language}>{code.toUpperCase()}</option>)}
      </select>
    </label>
  )
}

export function LocationAddress({ location }: { location: GuestLocation }) {
  const address = [location.address, location.city].filter(Boolean).join(', ')
  return address ? <p className="guest-address"><MapPin size={17} aria-hidden="true" />{address}</p> : null
}

export function GuestLinks({ location, text }: { location: GuestLocation; text: GuestMessages }) {
  const address = [location.name, location.address, location.city].filter(Boolean).join(', ')
  const links = [
    { label: text.menu, url: safeUrl(location.menu) },
    { label: text.website, url: safeUrl(location.website) },
    { label: text.maps, url: location.address || location.city ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(address) : undefined },
  ].filter(link => link.url)
  if (!links.length) return null
  return (
    <nav className="guest-links" aria-label={text.website}>
      {links.map(link => <a href={link.url} key={link.label} target="_blank" rel="noopener noreferrer">{link.label}<ArrowUpRight size={15} aria-hidden="true" /></a>)}
    </nav>
  )
}

export function PartyStepper({ text, value, change }: { text: string; value: number; change: (value: number) => void }) {
  return <div className="guest-party">
    <span>{text}</span>
    <div>
      <button type="button" aria-label={text + ' −'} disabled={value <= 1} onClick={() => change(value - 1)}><Minus size={19} aria-hidden="true" /></button>
      <output aria-label={text}>{value}</output>
      <button type="button" aria-label={text + ' +'} disabled={value >= 100} onClick={() => change(value + 1)}><Plus size={19} aria-hidden="true" /></button>
    </div>
  </div>
}
