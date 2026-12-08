import { Activity, Check, Clock3, ListOrdered, UsersRound } from 'lucide-react'

const guests = [
  { initials: 'MC', name: 'Maya Chen', time: '2 min', status: 'Waiting' },
  { initials: 'JR', name: 'Jordan Rivera', time: '5 min', status: 'Being served' },
  { initials: 'AP', name: 'Avery Patel', time: '8 min', status: 'Completed' },
]

export function QueuePreview() {
  return (
    <div className="queue-preview" aria-hidden="true">
      <div className="preview-heading">
        <span className="preview-icon"><ListOrdered size={20} /></span>
        <div><strong>Front desk</strong><small>Queue overview</small></div>
        <span className="preview-live"><i /> Live</span>
      </div>
      <div className="preview-metrics">
        <div><small><UsersRound size={14} /> Waiting</small><strong>08</strong></div>
        <div><small><Clock3 size={14} /> Avg. wait</small><strong>12 <sub>min</sub></strong></div>
        <div><small><Check size={14} /> Served</small><strong>24</strong></div>
      </div>
      <div className="preview-activity"><Activity size={15} /> Current queue</div>
      {guests.map(guest => (
        <div className="preview-guest" key={guest.name}>
          <span className="preview-avatar">{guest.initials}</span>
          <strong>{guest.name}</strong><small>{guest.time}</small><span>{guest.status}</span>
        </div>
      ))}
    </div>
  )
}
