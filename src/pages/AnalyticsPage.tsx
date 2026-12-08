import { Activity, Clock3, UsersRound } from 'lucide-react'
import { useState } from 'react'
import { QueryStatus } from '../components/AdminControls'
import { useWorkspaceQuery } from '../hooks/useWorkspaceQuery'
import type { AnalyticsData } from '../lib/workspaceAdmin'
import type { OperationalLocation } from '../types/operations'

const periods = [7,30,90]
const weekdays = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
const funnelKeys = [
  { id:'joined', label:'Joined' }, { id:'notified', label:'Notified' }, { id:'served', label:'Served' },
  { id:'walk_away', label:'Walk-away' }, { id:'not_served', label:'Not served' },
] as const

export function AnalyticsPage({ businessId, locations, initialLocation = '', hour12 }: {
  businessId: string; locations: OperationalLocation[]; initialLocation?: string; hour12: boolean
}) {
  const [days, setDays] = useState(7)
  const [location, setLocation] = useState(initialLocation)
  const { data, error, refresh } = useWorkspaceQuery<AnalyticsData>(businessId,'analytics',{days,location_id:location})
  const peak = data?.hours.reduce((best,count,index) => count > data.hours[best] ? index : best,0)

  return <div className="admin-stack">
    <header className="ops-section-panel admin-panel admin-panel-header">
      <div><h2>Guest activity</h2><p>Visits by location-local time, including today.</p></div>
      <div className="admin-inline-actions">
        <label className="admin-filter">Location<select value={location} aria-label="Analytics location" onChange={event => setLocation(event.target.value)}>
          <option value="">All locations</option>{locations.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
        <div className="admin-segmented" aria-label="Analytics period">{periods.map(period => <button type="button" key={period}
          aria-pressed={days === period} onClick={() => setDays(period)}>{period} days</button>)}</div>
      </div>
    </header>
    <QueryStatus error={error} refresh={refresh} loading={!data} />
    {data && <>
      <div className="analytics-summary">
        <Summary label="Total visits" value={data.total.toLocaleString()} icon={<UsersRound size={18} />} />
        <Summary label="Average wait" value={data.average_wait === null ? '—' : data.average_wait + ' min'} icon={<Clock3 size={18} />} />
        <Summary label="Busiest hour" value={data.total && peak !== undefined ? hourLabel(peak,hour12) : '—'} icon={<Activity size={18} />} />
      </div>
      <div className="analytics-grid">
        <section className="ops-section-panel admin-panel hourly-visits">
          <header className="admin-panel-header"><div><h2>Hourly visits</h2><p>Visit count by hour of arrival or scheduled time.</p></div></header>
          <HourlyChart hours={data.hours} hour12={hour12} />
        </section>
        <section className="ops-section-panel admin-panel">
          <header className="admin-panel-header"><div><h2>Lifecycle funnel</h2><p>Notifications include calls and sent messages.</p></div></header>
          <div className="analytics-funnel">{funnelKeys.map(({id,label},index) => {
            const count = data.funnel[id]
            return <div key={id} data-dropoff={index > 2}><span>{label}</span>
              <progress aria-label={label} max={Math.max(data.funnel.joined,1)} value={count} /><strong>{count}</strong></div>
          })}</div>
        </section>
        <WeekdayChart title="Average wait by day" description="Minutes before guests were called or served." values={data.weekdays.map(item => item.wait)} suffix=" min" />
        <WeekdayChart title="Average visitors by day" description="Party sizes averaged across occurrences of each weekday." values={data.weekdays.map(item => item.visitors)} suffix="" />
      </div>
    </>}
  </div>
}

function hourLabel(hour: number, hour12: boolean) {
  return hour12 ? (hour % 12 || 12) + (hour < 12 ? ' AM' : ' PM') : String(hour).padStart(2,'0') + ':00'
}

function Summary({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return <div className="ops-section-panel analytics-stat"><span>{icon}{label}</span><strong>{value}</strong></div>
}

function HourlyChart({ hours, hour12 }: { hours: number[]; hour12: boolean }) {
  const [selected, setSelected] = useState<number>()
  const max = Math.max(1,...hours)
  return <>
    <div className="analytics-hourly-scroll"><div className="analytics-hourly" aria-label="Hourly visits bar chart">
      {hours.map((count,hour) => <button key={hour} type="button" aria-pressed={selected === hour}
        aria-label={hourLabel(hour,hour12) + ', ' + count + ' visits'} title={hourLabel(hour,hour12) + ' · ' + count + ' visits'} onClick={() => setSelected(hour)}>
        <span className="analytics-hour-column"><i style={{ height:Math.max(2,count / max * 100) + '%' }} data-empty={count === 0} /></span>
        <span>{hour % 3 === 0 ? hourLabel(hour,hour12) : ''}</span>
      </button>)}
    </div></div>
    {selected !== undefined && <p role="status">{hourLabel(selected,hour12)} · {hours[selected]} visits</p>}
  </>
}

function WeekdayChart({ title, description, values, suffix }: { title: string; description: string; values: (number | null)[]; suffix: string }) {
  const max = Math.max(1,...values.map(value => value ?? 0))
  return <section className="ops-section-panel admin-panel">
    <header className="admin-panel-header"><div><h2>{title}</h2><p>{description}</p></div></header>
    <dl className="analytics-weekdays">{values.map((value,index) => <div key={weekdays[index]}>
      <dt>{weekdays[index]}</dt><dd><progress aria-label={weekdays[index]} max={max} value={value ?? 0} />
        <strong>{value === null ? '—' : value.toLocaleString() + suffix}</strong></dd>
    </div>)}</dl>
  </section>
}
