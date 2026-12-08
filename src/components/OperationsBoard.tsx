import { Bell, CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, LayoutGrid, List, Plus, Search, Trash2, UsersRound, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { addLabel, dateKey, dayDate, entryStatus, isPickup, listPath, shiftDay, statusLabels, stepDate, views, visitTime, waitMinutes, type BoardView, type EntryAction, type EntryStatus } from '../lib/operations'
import type { OperationalEntry, OperationalList } from '../types/operations'

function EntryCard({ entry, list, now, timezone, hour12, busy, action }: {
  entry: OperationalEntry; list: OperationalList; now: number; timezone: string; hour12: boolean; busy: boolean
  action: (entry: OperationalEntry, action: EntryAction) => void
}) {
  const status = entryStatus(entry.status)
  const called = ['called', 'ready', 'serving'].includes(entry.status) || Boolean(entry.called_at)
  const wait = waitMinutes(entry, now)
  const time = entry.scheduled_for ? new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', hour12, timeZone: timezone }).format(new Date(entry.scheduled_for)) : null
  return (
    <article className="entry-card">
      <div className="entry-card-heading">
        <span className="entry-ticket">#{String(entry.ticket_number).padStart(2, '0')}</span>
        <strong>{entry.guest_name}</strong>
        <span className="entry-status" data-status={status}>{status === 'waiting' && called ? isPickup(list) ? 'Ready' : 'Called' : statusLabels[status]}</span>
      </div>
      <div className="entry-meta">
        <span><Clock3 size={14} />{time ?? (status === 'waiting' ? wait + ' min' : wait + ' min wait')}</span>
        {time && status === 'waiting' && Date.parse(visitTime(entry)) <= now && <span>{wait} min wait</span>}
        <span><UsersRound size={14} />{entry.party_size ?? 1}</span>
        {entry.area_tag && <span className="entry-area">{entry.area_tag}</span>}
      </div>
      {status === 'waiting' && (
        <div className="entry-actions">
          {!called && <button type="button" className="ops-button call-action" disabled={busy} onClick={() => action(entry, isPickup(list) ? 'ready' : 'call')}>
            <Bell size={14} />{isPickup(list) ? 'Mark ready' : 'Call'}
          </button>}
          <button type="button" className="ops-icon" title="Showed" aria-label={'Showed: ' + entry.guest_name} disabled={busy} onClick={() => action(entry, 'showed')}><Check size={17} /></button>
          <button type="button" className="ops-icon" title="No show" aria-label={'No show: ' + entry.guest_name} disabled={busy} onClick={() => action(entry, 'no_show')}><X size={17} /></button>
          <button type="button" className="ops-icon" title="Cancel entry" aria-label={'Cancel: ' + entry.guest_name} disabled={busy} onClick={() => action(entry, 'cancelled')}><Trash2 size={15} /></button>
        </div>
      )}
    </article>
  )
}

interface BoardProps {
  lists: OperationalList[]
  entries?: OperationalEntry[]
  timezone: string
  hour12: boolean
  now: number
  today: string
  day: string
  view: BoardView
  range: { start: string; end: string }
  pending: Set<string>
  setDay: (day: string) => void
  setView: (view: BoardView) => void
  quickAdd: (list: OperationalList, day: string) => void
  entryAction: (entry: OperationalEntry, action: EntryAction) => void
}

export function OperationsBoard({ lists, entries, timezone, hour12, now, today, day, view, range, pending, setDay, setView, quickAdd, entryAction }: BoardProps) {
  const [statuses, setStatuses] = useState<EntryStatus[]>([])
  const [search, setSearch] = useState('')
  const [mobileList, setMobileList] = useState('')
  const listById = new Map(lists.map(list => [list.id, list]))
  const query = search.trim().toLocaleLowerCase()
  const filtered = (entries ?? []).filter(entry => {
    if (!listById.has(entry.list_id) || (statuses.length && !statuses.includes(entryStatus(entry.status)))) return false
    const entryDay = dateKey(visitTime(entry), timezone)
    if (entryDay < range.start || entryDay > range.end) return false
    return !query || [entry.guest_name, entry.guest_phone, entry.guest_email, entry.area_tag, '#' + String(entry.ticket_number).padStart(2, '0')]
      .some(value => value?.toLocaleLowerCase().includes(query))
  }).sort((a, b) => Date.parse(visitTime(a)) - Date.parse(visitTime(b)) || a.ticket_number - b.ticket_number)

  const byDate = new Map<string, OperationalEntry[]>()
  const byHour = new Map<string, OperationalEntry[]>()
  const hourFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', hour12, timeZone: timezone })
  if (view === 'Day' || view === 'Week' || view === 'Month') {
    const groups = view === 'Day' ? byHour : byDate
    filtered.forEach(entry => {
      const visit = visitTime(entry)
      const key = view === 'Day' ? hourFormat.format(new Date(visit)) : dateKey(visit, timezone)
      const group = groups.get(key) ?? []
      group.push(entry)
      groups.set(key, group)
    })
  }
  const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })
  const calendarDays: string[] = []
  if (view === 'Week' || view === 'Month') {
    const leading = view === 'Month' ? (dayDate(range.start).getUTCDay() + 6) % 7 : 0
    for (let date = shiftDay(range.start, -leading); date <= range.end; date = shiftDay(date, 1)) calendarDays.push(date)
    while (calendarDays.length % 7 !== 0) calendarDays.push(shiftDay(calendarDays[calendarDays.length - 1], 1))
  }
  const renderCards = (rows: OperationalEntry[]) => rows.map(entry => {
    const list = listById.get(entry.list_id)
    return list && <EntryCard key={entry.id} entry={entry} list={list} now={now} timezone={timezone} hour12={hour12}
      busy={pending.has(entry.id)} action={entryAction} />
  })

  return (
    <section className="ops-board" aria-label="Guest board">
      <div className="board-tools">
        <div className="board-date">
          <button className="ops-icon" type="button" aria-label="Previous date" onClick={() => setDay(stepDate(day, view, -1))}><ChevronLeft size={17} /></button>
          <button className="ops-button" type="button" title="Go to today" onClick={() => setDay(today)}>
            <CalendarDays size={15} />
            {view === 'Month' ? new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(dayDate(day))
              : view === 'Week' ? dateFormat.format(dayDate(range.start)) + ' – ' + dateFormat.format(dayDate(range.end))
              : day === today ? 'Today' : dateFormat.format(dayDate(day))}
          </button>
          <button className="ops-icon" type="button" aria-label="Next date" onClick={() => setDay(stepDate(day, view, 1))}><ChevronRight size={17} /></button>
        </div>
        <label className="board-search"><Search size={16} aria-hidden="true" /><span className="sr-only">Search guests</span>
          <input type="search" placeholder="Search guests…" value={search} onChange={event => setSearch(event.target.value)} />
        </label>
        <label className="board-view"><LayoutGrid size={16} aria-hidden="true" />View
          <select aria-label="Board view" value={view} onChange={event => setView(event.target.value as BoardView)}>
            {views.map(option => <option key={option}>{option}</option>)}
          </select>
        </label>
      </div>
      <div className="board-filters" aria-label="Entry status filters">
        {(Object.entries(statusLabels) as [EntryStatus, string][]).map(([status, label]) => (
          <button key={status} type="button" aria-pressed={statuses.includes(status)} onClick={() => setStatuses(current =>
            current.includes(status) ? current.filter(item => item !== status) : [...current, status])}><i data-status={status} />{label}</button>
        ))}
      </div>
      {!entries ? <div className="ops-empty" role="status">Loading entries…</div> : !lists.length
        ? <div className="ops-empty">Create a list to start adding guests.</div>
        : view === 'Columns' ? (
          <>
            {lists.length > 1 && <label className="board-mobile-lists">List
              <select value={mobileList} onChange={event => setMobileList(event.target.value)}>
                <option value="">All lists</option>{lists.map(list => <option key={list.id} value={list.id}>{list.name}</option>)}
              </select>
            </label>}
            <div className="board-columns">
              {lists.map(list => {
                const rows = filtered.filter(entry => entry.list_id === list.id)
                const hiddenOnMobile = Boolean(mobileList && listById.has(mobileList) && list.id !== mobileList)
                return (
                  <section key={list.id} className="board-column" data-mobile-hidden={hiddenOnMobile}>
                    <header><Link to={listPath(list)}><List size={17} />{list.name}<span>{rows.length}</span></Link>
                      <button className="ops-button" type="button" disabled={!list.is_active} onClick={() => quickAdd(list, day)}><Plus size={16} />{addLabel(list)}</button></header>
                    <div className="board-cards">{rows.length ? renderCards(rows) : <p className="board-empty">No entries for this view.</p>}</div>
                  </section>
                )
              })}
            </div>
          </>
        ) : view === 'Week' || view === 'Month' ? (
          <div className="board-calendar-scroll">
            <div className={'board-calendar ' + view.toLowerCase()}>
              {Array.from({ length: 7 }, (_, index) => <div key={index} className="calendar-weekday">
                {new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone: 'UTC' }).format(dayDate(shiftDay('2026-01-05', index)))}
              </div>)}
              {calendarDays.map(date => {
                const rows = byDate.get(date) ?? []
                const active = date >= range.start && date <= range.end
                return (
                  <section key={date} className="calendar-day" data-outside={!active} data-today={date === today}>
                    <button type="button" className="calendar-number" aria-label={'Open ' + dateFormat.format(dayDate(date))} onClick={() => { setDay(date); setView('Day') }}>
                      {Number(date.slice(-2))}{view === 'Month' && rows.length > 0 && <span>{rows.length} {rows.length === 1 ? 'entry' : 'entries'}</span>}
                    </button>
                    {view === 'Week' && rows.map(entry => <button key={entry.id} type="button" className="calendar-entry" onClick={() => { setDay(date); setView('Day') }}>{entry.guest_name}</button>)}
                  </section>
                )
              })}
            </div>
          </div>
        ) : (
          <section className="board-column">
            <header><h2>{view === 'Day' ? dateFormat.format(dayDate(day)) + ' schedule' : 'All entries'} <span>{filtered.length}</span></h2>
              <div className="board-add-buttons">{lists.filter(list => list.is_active).map(list => <button key={list.id} type="button" className="ops-button" onClick={() => quickAdd(list, day)}><Plus size={15} />{addLabel(list)}</button>)}</div>
            </header>
            <div className="board-cards">
              {!filtered.length && <p className="board-empty">No entries for this view.</p>}
              {view === 'Day' ? [...byHour].map(([hour, rows]) => (
                <section key={hour} className="board-hour"><h3>{hour}</h3>{renderCards(rows)}</section>
              )) : renderCards(filtered)}
            </div>
          </section>
        )}
    </section>
  )
}
