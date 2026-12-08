import { Activity, ChevronDown, Clock3, UsersRound } from 'lucide-react'
import { entryStatus, statusLabels, visitTime, waitMinutes } from '../lib/operations'
import type { OperationalEntry, OperationalLocation } from '../types/operations'

export function LocationKpis({ location, entries, todayEntries, now, hour12, editCapacity, toggleFull, pending }: {
  location: OperationalLocation; entries?: OperationalEntry[]; todayEntries: OperationalEntry[]; now: number; hour12: boolean
  editCapacity: () => void; toggleFull: () => void; pending: boolean
}) {
  const waiting = entries?.filter(entry => entryStatus(entry.status) === 'waiting' && !entry.called_at
    && !['called', 'ready', 'serving'].includes(entry.status) && Date.parse(visitTime(entry)) <= now)
  const ahead = waiting?.reduce((total, entry) => total + (entry.party_size ?? 1), 0)
  const servedAtOnce = location.served_at_once || 1
  const duration = location.default_service_minutes || 15
  const estimate = ahead === undefined ? null : Math.ceil(ahead / servedAtOnce) * duration
  const servedAround = estimate === null ? '—' : new Intl.DateTimeFormat(undefined, {
    hour: 'numeric', minute: '2-digit', hour12, timeZone: location.timezone || 'UTC',
  }).format(new Date(now + estimate * 60000))
  const breakdown = { waiting: 0, showed: 0, no_show: 0, cancelled: 0 }
  const activity = Array.from({ length: 12 }, () => 0)
  const hourFormat = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: location.timezone || 'UTC' })
  let visitors = 0
  let waitTotal = 0
  let measured = 0
  todayEntries.forEach(entry => {
    const status = entryStatus(entry.status)
    breakdown[status]++
    visitors += entry.party_size ?? 1
    activity[Math.floor(Number(hourFormat.format(new Date(visitTime(entry)))) / 2)]++
    if (entry.called_at || (status === 'showed' && entry.completed_at)) {
      waitTotal += waitMinutes(entry, now)
      measured++
    }
  })
  const maximum = Math.max(...activity, 1)
  const full = Boolean(location.turnly_settings?.marked_full)
  const occupancy = location.current_occupancy ?? 0
  const capacity = location.capacity ?? 0

  return (
    <div className="ops-kpis">
      <section className="kpi-panel">
        <h2><Activity size={16} /> Right now</h2>
        <div className="kpi-grid">
          <details className="metric-popover">
            <summary><span><UsersRound size={15} />Occupancy<ChevronDown size={14} /></span><strong>{occupancy}<small> / {capacity || '—'}</small></strong>
              {(full || (capacity > 0 && occupancy >= capacity)) && <em>Full</em>}</summary>
            <div className="kpi-popover-content">
              <button type="button" className="ops-button" disabled={pending} onClick={toggleFull}>{full ? 'Remove full override' : 'Mark as full'}</button>
              <button type="button" className="ops-button" onClick={editCapacity}>Edit location capacity</button>
            </div>
          </details>
          <details className="metric-popover">
            <summary><span><Clock3 size={15} />Wait time<ChevronDown size={14} /></span><strong>{estimate ?? '—'}<small>{estimate !== null && ' min'}</small></strong></summary>
            <div className="kpi-popover-content">
              <dl><dt>Served around</dt><dd>{servedAround}</dd><dt>Visitors ahead</dt><dd>{ahead ?? '—'}</dd>
                <dt>Served at a time</dt><dd>{servedAtOnce}</dd><dt>Service duration</dt><dd>{duration} min</dd></dl>
              <button type="button" className="ops-button" onClick={editCapacity}>Edit service duration</button>
            </div>
          </details>
        </div>
      </section>
      <section className="kpi-panel">
        <h2><CalendarIcon /> Today</h2>
        <div className="kpi-grid kpi-today">
          <div className="kpi-static"><span>Activity</span><div className="activity-bars" aria-label={todayEntries.length + ' parties today'} role="img">
            {activity.map((value, index) => <i key={index} title={value + ' parties'} style={{ height: (value ? 18 + value / maximum * 82 : 10) + '%' }} />)}
          </div></div>
          <details className="metric-popover">
            <summary><span>Visitors<ChevronDown size={14} /></span><strong>{entries ? visitors : '—'}</strong></summary>
            <div className="kpi-popover-content"><dl>
              {Object.entries(statusLabels).map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{breakdown[key as keyof typeof breakdown]}</dd></div>)}
              <div><dt>Total parties</dt><dd>{todayEntries.length}</dd></div>
            </dl></div>
          </details>
          <div className="kpi-static"><span>Avg wait</span><strong>{measured ? Math.round(waitTotal / measured) : '—'}<small>{measured > 0 && ' min'}</small></strong></div>
        </div>
      </section>
    </div>
  )
}

function CalendarIcon() {
  return <Clock3 size={16} aria-hidden="true" />
}
